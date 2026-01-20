/*
 * HY-M302 Arduino Controller
 *
 * Supports all components on the HY-M302 9-in-1 sensor shield:
 * - Red LED (D12), Blue LED (D13)
 * - RGB LED (D9, D10, D11)
 * - DHT11 Temperature/Humidity (D4)
 * - LM35 Temperature (A2)
 * - LDR Light Sensor (A1)
 * - Potentiometer (A0)
 * - Buzzer (D5)
 * - IR Receiver (D6)
 * - Buttons B1 (D2), B2 (D3)
 *
 * Required Libraries:
 * - DHT sensor library by Adafruit
 * - IRremote by shirriff
 */

#include <DHT.h>
#include <IRremote.hpp>

// Pin Definitions - HY-M302 Shield
#define PIN_BUTTON_1    2
#define PIN_BUTTON_2    3
#define PIN_DHT11       4
#define PIN_BUZZER      5
#define PIN_IR_RECV     6
#define PIN_RGB_RED     9
#define PIN_RGB_GREEN   10
#define PIN_RGB_BLUE    11
#define PIN_LED_RED     12
#define PIN_LED_BLUE    13
#define PIN_POT         A0
#define PIN_LDR         A1
#define PIN_LM35        A2

// DHT Sensor
#define DHTTYPE DHT11
DHT dht(PIN_DHT11, DHTTYPE);

// Variables
String inputBuffer = "";
unsigned long lastIRCode = 0;
bool buzzerOn = false;
int currentBuzzerFreq = 1000;  // Store current frequency for BEEP command

// Button state tracking for auto-detection
int lastB1State = HIGH;
int lastB2State = HIGH;

void setup() {
  Serial.begin(9600);

  // Initialize pins
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_BLUE, OUTPUT);
  pinMode(PIN_RGB_RED, OUTPUT);
  pinMode(PIN_RGB_GREEN, OUTPUT);
  pinMode(PIN_RGB_BLUE, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_BUTTON_1, INPUT_PULLUP);
  pinMode(PIN_BUTTON_2, INPUT_PULLUP);

  // Initialize DHT sensor
  dht.begin();

  // Initialize IR receiver (disable LED feedback to avoid conflict with Blue LED on pin 13)
  IrReceiver.begin(PIN_IR_RECV, DISABLE_LED_FEEDBACK);

  // Turn off all outputs initially
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_LED_BLUE, LOW);
  analogWrite(PIN_RGB_RED, 0);
  analogWrite(PIN_RGB_GREEN, 0);
  analogWrite(PIN_RGB_BLUE, 0);
  noTone(PIN_BUZZER);

  Serial.println("INFO:HY-M302:1.0:READY");
}

void loop() {
  // Check for IR signals
  if (IrReceiver.decode()) {
    lastIRCode = IrReceiver.decodedIRData.decodedRawData;
    IrReceiver.resume();
  }

  // Check for button state changes (auto-detect and send)
  int b1 = digitalRead(PIN_BUTTON_1);
  int b2 = digitalRead(PIN_BUTTON_2);
  if (b1 != lastB1State || b2 != lastB2State) {
    lastB1State = b1;
    lastB2State = b2;
    Serial.print("DATA:BUTTON:");
    Serial.print(!b1);  // Inverted because of pull-up
    Serial.print(":");
    Serial.println(!b2);
  }

  // Process serial commands
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') {
      processCommand(inputBuffer);
      inputBuffer = "";
    } else if (c != '\r') {
      inputBuffer += c;
    }
  }
}

void processCommand(String cmd) {
  cmd.trim();

  if (cmd.length() == 0) return;

  // PING command
  if (cmd == "PING") {
    Serial.println("PONG");
    return;
  }

  // INFO command
  if (cmd == "INFO") {
    Serial.println("INFO:HY-M302:1.0");
    return;
  }

  // Parse command parts
  int firstColon = cmd.indexOf(':');
  if (firstColon == -1) {
    Serial.println("ERROR:INVALID_FORMAT");
    return;
  }

  String command = cmd.substring(0, firstColon);
  String params = cmd.substring(firstColon + 1);

  // LED commands
  if (command == "LED") {
    handleLED(params);
  }
  // RGB commands
  else if (command == "RGB") {
    handleRGB(params);
  }
  // Buzzer commands
  else if (command == "BUZZER") {
    handleBuzzer(params);
  }
  // Sensor commands
  else if (command == "SENSOR") {
    handleSensor(params);
  }
  // Button commands
  else if (command == "BUTTON") {
    handleButton(params);
  }
  // IR commands
  else if (command == "IR") {
    handleIR(params);
  }
  else {
    Serial.println("ERROR:UNKNOWN_COMMAND");
  }
}

void handleLED(String params) {
  int colonPos = params.indexOf(':');
  String led = (colonPos == -1) ? params : params.substring(0, colonPos);
  String action = (colonPos == -1) ? "" : params.substring(colonPos + 1);

  int pin = -1;
  if (led == "RED") pin = PIN_LED_RED;
  else if (led == "BLUE") pin = PIN_LED_BLUE;

  if (pin == -1) {
    Serial.println("ERROR:INVALID_LED");
    return;
  }

  if (action == "ON") {
    digitalWrite(pin, HIGH);
    Serial.print("OK:LED:");
    Serial.print(led);
    Serial.println(":ON");
  }
  else if (action == "OFF") {
    digitalWrite(pin, LOW);
    Serial.print("OK:LED:");
    Serial.print(led);
    Serial.println(":OFF");
  }
  else if (action == "TOGGLE") {
    int state = !digitalRead(pin);
    digitalWrite(pin, state);
    Serial.print("OK:LED:");
    Serial.print(led);
    Serial.print(":");
    Serial.println(state ? "ON" : "OFF");
  }
  else if (action == "STATUS") {
    int state = digitalRead(pin);
    Serial.print("DATA:LED:");
    Serial.print(led);
    Serial.print(":");
    Serial.println(state ? "ON" : "OFF");
  }
  else {
    Serial.println("ERROR:INVALID_ACTION");
  }
}

void handleRGB(String params) {
  // Expected format: R:G:B (e.g., "255:128:0")
  int firstColon = params.indexOf(':');
  int secondColon = params.indexOf(':', firstColon + 1);

  if (firstColon == -1 || secondColon == -1) {
    Serial.println("ERROR:RGB_FORMAT");
    return;
  }

  int r = params.substring(0, firstColon).toInt();
  int g = params.substring(firstColon + 1, secondColon).toInt();
  int b = params.substring(secondColon + 1).toInt();

  // Constrain values
  r = constrain(r, 0, 255);
  g = constrain(g, 0, 255);
  b = constrain(b, 0, 255);

  analogWrite(PIN_RGB_RED, r);
  analogWrite(PIN_RGB_GREEN, g);
  analogWrite(PIN_RGB_BLUE, b);

  Serial.print("OK:RGB:");
  Serial.print(r);
  Serial.print(":");
  Serial.print(g);
  Serial.print(":");
  Serial.println(b);
}

void handleBuzzer(String params) {
  int colonPos = params.indexOf(':');
  String action = (colonPos == -1) ? params : params.substring(0, colonPos);
  String value = (colonPos == -1) ? "" : params.substring(colonPos + 1);

  if (action == "ON") {
    tone(PIN_BUZZER, 1000);
    buzzerOn = true;
    Serial.println("OK:BUZZER:ON");
  }
  else if (action == "OFF") {
    noTone(PIN_BUZZER);
    buzzerOn = false;
    Serial.println("OK:BUZZER:OFF");
  }
  else if (action == "TONE") {
    int freq = value.toInt();
    if (freq > 0) {
      currentBuzzerFreq = freq;  // Store frequency for BEEP command
      tone(PIN_BUZZER, freq);
      buzzerOn = true;
      Serial.print("OK:BUZZER:TONE:");
      Serial.println(freq);
    } else {
      Serial.println("ERROR:INVALID_FREQUENCY");
    }
  }
  else if (action == "BEEP") {
    int duration = value.toInt();
    if (duration > 0) {
      tone(PIN_BUZZER, currentBuzzerFreq, duration);  // Use stored frequency
      Serial.print("OK:BUZZER:BEEP:");
      Serial.println(duration);
    } else {
      Serial.println("ERROR:INVALID_DURATION");
    }
  }
  else if (action == "STATUS") {
    Serial.print("DATA:BUZZER:");
    Serial.println(buzzerOn ? "ON" : "OFF");
  }
  else {
    Serial.println("ERROR:INVALID_ACTION");
  }
}

void handleSensor(String params) {
  if (params == "DHT" || params == "DHT11") {
    float temp = dht.readTemperature();
    float humidity = dht.readHumidity();

    if (isnan(temp) || isnan(humidity)) {
      Serial.println("ERROR:DHT_READ_FAILED");
      return;
    }

    Serial.print("DATA:DHT:");
    Serial.print(temp, 1);
    Serial.print(":");
    Serial.println(humidity, 1);
  }
  else if (params == "LM35") {
    int rawValue = analogRead(PIN_LM35);
    // Convert to temperature: (voltage * 100)
    // For 5V reference: temp = (rawValue * 5.0 / 1024.0) * 100
    float temp = (rawValue * 500.0) / 1024.0;

    Serial.print("DATA:LM35:");
    Serial.println(temp, 1);
  }
  else if (params == "LDR") {
    int value = analogRead(PIN_LDR);
    Serial.print("DATA:LDR:");
    Serial.println(value);
  }
  else if (params == "POT") {
    int value = analogRead(PIN_POT);
    Serial.print("DATA:POT:");
    Serial.println(value);
  }
  else if (params == "ALL") {
    // Read all sensors
    float dhtTemp = dht.readTemperature();
    float dhtHum = dht.readHumidity();
    int lm35Raw = analogRead(PIN_LM35);
    float lm35Temp = (lm35Raw * 500.0) / 1024.0;
    int ldr = analogRead(PIN_LDR);
    int pot = analogRead(PIN_POT);

    Serial.print("DATA:ALL:{\"dht\":{\"t\":");
    if (!isnan(dhtTemp)) Serial.print(dhtTemp, 1);
    else Serial.print("null");
    Serial.print(",\"h\":");
    if (!isnan(dhtHum)) Serial.print(dhtHum, 1);
    else Serial.print("null");
    Serial.print("},\"lm35\":");
    Serial.print(lm35Temp, 1);
    Serial.print(",\"ldr\":");
    Serial.print(ldr);
    Serial.print(",\"pot\":");
    Serial.print(pot);
    Serial.println("}");
  }
  else {
    Serial.println("ERROR:UNKNOWN_SENSOR");
  }
}

void handleButton(String params) {
  if (params == "STATUS") {
    int b1 = !digitalRead(PIN_BUTTON_1);  // Inverted because of pull-up
    int b2 = !digitalRead(PIN_BUTTON_2);

    Serial.print("DATA:BUTTON:");
    Serial.print(b1);
    Serial.print(":");
    Serial.println(b2);
  }
  else if (params == "B1") {
    int state = !digitalRead(PIN_BUTTON_1);
    Serial.print("DATA:BUTTON:B1:");
    Serial.println(state);
  }
  else if (params == "B2") {
    int state = !digitalRead(PIN_BUTTON_2);
    Serial.print("DATA:BUTTON:B2:");
    Serial.println(state);
  }
  else {
    Serial.println("ERROR:INVALID_BUTTON");
  }
}

void handleIR(String params) {
  if (params == "LAST") {
    Serial.print("DATA:IR:0x");
    Serial.println(lastIRCode, HEX);
  }
  else if (params == "CLEAR") {
    lastIRCode = 0;
    Serial.println("OK:IR:CLEARED");
  }
  else {
    Serial.println("ERROR:INVALID_IR_CMD");
  }
}
