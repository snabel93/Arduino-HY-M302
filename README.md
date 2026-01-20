# HY-M302 Control Panel using Web Serial

A web-based control panel for the HY-M302 Arduino multifunction sensor shield, using the Web Serial API for direct browser-to-Arduino communication.

![HY-M302 Control Panel](HY-M302-Control-Panel-Example.jpg)

## Features

- **Real-time sensor monitoring**: DHT11 (temperature/humidity), LM35 (temperature), LDR (light level), Potentiometer
- **LED control**: Red LED, Blue LED, RGB LED with individual colour channel sliders
- **Buzzer control**: Adjustable frequency (100-2400 Hz), on/off toggle, and beep function
- **Button status**: Real-time monitoring of B1 and B2 button states
- **IR receiver**: Displays received IR remote codes
- **Auto-refresh**: Automatic sensor data polling

---

## Web Serial API

### What is Web Serial?

The Web Serial API is a browser-native JavaScript API that allows web pages to communicate directly with serial devices such as Arduino boards, microcontrollers, and other hardware. It eliminates the need for intermediate software, browser plugins, or backend servers.

### How it Works

1. The user clicks a "Connect" button which triggers a browser permission dialog
2. The user selects their serial device (e.g., Arduino Uno on COM3)
3. The browser establishes a direct serial connection
4. JavaScript can then send and receive data over the serial port

### Key Benefits

- **No installation required**: Works directly in the browser
- **No backend server**: Pure frontend solution
- **Secure**: Requires explicit user permission for each connection
- **Real-time**: Direct communication with minimal latency

### Web Serial Restrictions

The Web Serial API has several important limitations:

| Restriction | Description |
|-------------|-------------|
| **Browser Support** | Only supported in Chromium-based browsers (Chrome, Edge, Opera). Not supported in Firefox or Safari. |
| **HTTPS Required** | Must be served over HTTPS in production, or from `localhost` during development. |
| **User Gesture** | Connection must be initiated by a user action (e.g., button click). Cannot auto-connect on page load. |
| **Permission Per Session** | Users must grant permission each time they connect (no persistent permissions). |
| **Single Tab Access** | Only one browser tab can access a serial port at a time. |
| **Local Device Only** | Can only access devices physically connected to the user's computer. |
| **No Mobile Support** | Not available on mobile browsers (iOS/Android). |

---

## Web Application

### Overview

The web application is a single-page dashboard built with HTML, CSS (Tailwind CSS), and vanilla JavaScript. It provides a dark-themed interface for controlling all components of the HY-M302 shield.

### File Structure

```
├── index.html          # Main HTML page with UI layout
├── js/
│   ├── serial.js       # Reusable Web Serial connection module
│   └── app.js          # Application logic and UI handlers
└── arduino/
    └── HY_M302_Controller/
        └── HY_M302_Controller.ino  # Arduino sketch
```

### Components

#### serial.js
A reusable module that wraps the Web Serial API, providing:
- Connection and disconnection handling
- Automatic data buffering and line parsing
- Event callbacks for connection state changes
- Error handling

#### app.js
The main application logic including:
- UI element bindings and event handlers
- Command throttling to prevent serial buffer overflow
- Sensor data parsing and display updates
- State management for LEDs, buzzer, and controls

#### index.html
The user interface featuring:
- Connection status indicator
- Sensor data display cards
- LED toggle switches and RGB colour sliders
- Buzzer frequency control with slider
- Button status indicators
- IR code display

### Serial Command Protocol

Commands are sent as text strings with newline terminators:

| Command | Description | Example |
|---------|-------------|---------|
| `LED:RED:ON/OFF` | Control red LED | `LED:RED:ON` |
| `LED:BLUE:ON/OFF` | Control blue LED | `LED:BLUE:OFF` |
| `RGB:r:g:b` | Set RGB LED colour (0-255 each) | `RGB:255:128:0` |
| `BUZZER:ON/OFF` | Toggle buzzer | `BUZZER:ON` |
| `BUZZER:TONE:freq` | Set buzzer frequency | `BUZZER:TONE:1000` |
| `BUZZER:BEEP:duration` | Play beep (ms) | `BUZZER:BEEP:200` |
| `READ:ALL` | Read all sensor values | `READ:ALL` |

Responses from Arduino:
- `OK:COMMAND` - Command executed successfully
- `DATA:TYPE:VALUE` - Sensor data response
- `ERROR:MESSAGE` - Error occurred

---

## Arduino Sketch

### Overview

The Arduino sketch (`HY_M302_Controller.ino`) handles serial communication with the web application and controls all hardware components on the HY-M302 shield.

### Pin Assignments

| Component | Pin | Type |
|-----------|-----|------|
| DHT11 Sensor | D4 | Digital |
| Red LED | D12 | Digital Output |
| Blue LED | D13 | Digital Output |
| RGB Red | D9 | PWM Output |
| RGB Green | D10 | PWM Output |
| RGB Blue | D11 | PWM Output |
| Buzzer | D5 | PWM Output |
| IR Receiver | D6 | Digital Input |
| Button B1 | D2 | Digital Input (Pull-up) |
| Button B2 | D3 | Digital Input (Pull-up) |
| LM35 Sensor | A0 | Analog Input |
| Potentiometer | A1 | Analog Input |
| LDR Sensor | A2 | Analog Input |

### Required Libraries

Install these libraries via the Arduino Library Manager:

1. **DHT sensor library** by Adafruit
   - Search for "DHT sensor library" in Library Manager
   - Author: Adafruit
   - Also install the dependency "Adafruit Unified Sensor"

2. **IRremote** by shirriff, ArminJo
   - Search for "IRremote" in Library Manager
   - Author: shirriff, ArminJo

### Key Features

- **Command parsing**: Processes incoming serial commands and executes appropriate actions
- **Sensor reading**: Reads all analog and digital sensors
- **Button auto-detection**: Automatically sends button state changes without polling
- **IR code capture**: Detects and reports IR remote signals
- **PWM control**: Smooth control of RGB LED and buzzer frequency

---

## Getting Started

### Prerequisites

- Arduino Uno (or compatible board)
- HY-M302 Multifunction Sensor Shield
- USB cable
- Chrome or Edge browser
- Arduino IDE

### Step 1: Install Arduino Libraries

1. Open the Arduino IDE
2. Go to **Sketch** → **Include Library** → **Manage Libraries...**
3. Search for and install:
   - "DHT sensor library" by Adafruit
   - "IRremote" by shirriff, ArminJo
4. When prompted, also install any required dependencies

### Step 2: Upload the Arduino Sketch

1. Open `arduino/HY_M302_Controller/HY_M302_Controller.ino` in Arduino IDE
2. Connect your Arduino Uno via USB
3. Select your board: **Tools** → **Board** → **Arduino Uno**
4. Select your port: **Tools** → **Port** → (select the COM port for your Arduino)
5. Click the **Upload** button (→ arrow)
6. Wait for "Done uploading" message

### Step 3: Open the Web Application

1. Open `index.html` in Chrome or Edge browser
   - You can simply double-click the file, or
   - Use a local web server (e.g., VS Code Live Server extension)
2. Click the **Connect** button
3. Select your Arduino from the port selection dialog
4. The status indicator should turn green when connected

### Step 4: Using the Control Panel

- **Sensors**: Click "Read All" or enable "Auto" for continuous monitoring
- **LEDs**: Use toggle switches to control Red and Blue LEDs
- **RGB LED**: Adjust the R, G, B sliders to set colours
- **Buzzer**: Use the frequency slider and On/Off toggle, or click "Beep" for a short tone
- **Buttons**: Press B1 or B2 on the shield to see status updates
- **IR Receiver**: Point an IR remote at the receiver to see decoded values

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Web Serial not supported" | Use Chrome or Edge browser |
| Port not appearing in list | Check USB connection, install Arduino drivers if needed |
| No response from Arduino | Ensure sketch is uploaded, check baud rate (9600) |
| RGB slider errors | Normal during fast sliding - commands are throttled |
| Blue LED flickers | This is fixed in the current sketch version |

---

## License

This project is open source and available for educational and personal use.
