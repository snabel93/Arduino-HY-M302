/**
 * HY-M302 Arduino Controller App
 * Main application logic for controlling the Arduino shield
 */

// Initialize serial connection
const serial = new SerialConnection();

// State
const state = {
  connected: false,
  ledRed: false,
  ledBlue: false,
  rgb: { r: 0, g: 0, b: 0 },
  buzzerOn: false,
  buzzerFreq: 1000,
  autoRefresh: false,
  autoRefreshInterval: null,
  sensors: {
    dht: { temp: null, humidity: null },
    lm35: null,
    ldr: null,
    pot: null
  },
  buttons: { b1: false, b2: false },
  lastIR: '0x0'
};

// Serial monitor log
const serialLog = [];

// Throttle timers (prevents serial buffer overflow)
let rgbThrottleTimer = null;
let buzzerThrottleTimer = null;
const MAX_LOG_ENTRIES = 100;

// DOM Elements
let elements = {};

/**
 * Initialize the application
 */
function init() {
  // Check for Web Serial support
  if (!SerialConnection.isSupported()) {
    showError('Web Serial API is not supported. Please use Chrome or Edge browser.');
    document.getElementById('connectBtn').disabled = true;
    return;
  }

  // Cache DOM elements
  cacheElements();

  // Set up event listeners
  setupEventListeners();

  // Set up serial callbacks
  setupSerialCallbacks();

  // Update UI to initial state
  updateConnectionUI();
}

/**
 * Cache frequently used DOM elements
 */
function cacheElements() {
  elements = {
    // Connection
    connectBtn: document.getElementById('connectBtn'),
    disconnectBtn: document.getElementById('disconnectBtn'),
    connectionStatus: document.getElementById('connectionStatus'),
    statusDot: document.getElementById('statusDot'),

    // LEDs
    ledRedBtn: document.getElementById('ledRedBtn'),
    ledBlueBtn: document.getElementById('ledBlueBtn'),
    ledRedIndicator: document.getElementById('ledRedIndicator'),
    ledBlueIndicator: document.getElementById('ledBlueIndicator'),

    // RGB
    rgbRSlider: document.getElementById('rgbRSlider'),
    rgbGSlider: document.getElementById('rgbGSlider'),
    rgbBSlider: document.getElementById('rgbBSlider'),
    rgbRValue: document.getElementById('rgbRValue'),
    rgbGValue: document.getElementById('rgbGValue'),
    rgbBValue: document.getElementById('rgbBValue'),
    rgbPreview: document.getElementById('rgbPreview'),

    // Buzzer
    buzzerToggle: document.getElementById('buzzerToggle'),
    buzzerFreqSlider: document.getElementById('buzzerFreqSlider'),
    buzzerFreqValue: document.getElementById('buzzerFreqValue'),
    buzzerBeepBtn: document.getElementById('buzzerBeepBtn'),

    // Sensors
    dhtTemp: document.getElementById('dhtTemp'),
    dhtHumidity: document.getElementById('dhtHumidity'),
    lm35Temp: document.getElementById('lm35Temp'),
    ldrValue: document.getElementById('ldrValue'),
    potValue: document.getElementById('potValue'),
    refreshSensorsBtn: document.getElementById('refreshSensorsBtn'),
    autoRefreshToggle: document.getElementById('autoRefreshToggle'),

    // Buttons & IR
    button1Status: document.getElementById('button1Status'),
    button2Status: document.getElementById('button2Status'),
    lastIRCode: document.getElementById('lastIRCode'),
    clearIRBtn: document.getElementById('clearIRBtn'),

    // Serial Monitor
    serialMonitor: document.getElementById('serialMonitor'),
    commandInput: document.getElementById('commandInput'),
    sendCommandBtn: document.getElementById('sendCommandBtn'),
    clearLogBtn: document.getElementById('clearLogBtn')
  };
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  // Connection buttons
  elements.connectBtn.addEventListener('click', connect);
  elements.disconnectBtn.addEventListener('click', disconnect);

  // LED buttons
  elements.ledRedBtn.addEventListener('click', () => toggleLED('RED'));
  elements.ledBlueBtn.addEventListener('click', () => toggleLED('BLUE'));

  // RGB controls
  elements.rgbRSlider.addEventListener('input', handleRGBSliderChange);
  elements.rgbGSlider.addEventListener('input', handleRGBSliderChange);
  elements.rgbBSlider.addEventListener('input', handleRGBSliderChange);

  // Buzzer controls
  elements.buzzerToggle.addEventListener('click', toggleBuzzer);
  elements.buzzerFreqSlider.addEventListener('input', handleBuzzerFreqChange);
  elements.buzzerBeepBtn.addEventListener('click', () => {
    const freq = elements.buzzerFreqSlider.value;
    sendCommand(`BUZZER:TONE:${freq}`);
    setTimeout(() => sendCommand('BUZZER:OFF'), 200);
  });

  // Sensor controls
  elements.refreshSensorsBtn.addEventListener('click', refreshSensors);
  elements.autoRefreshToggle.addEventListener('change', toggleAutoRefresh);

  // IR controls
  elements.clearIRBtn.addEventListener('click', () => sendCommand('IR:CLEAR'));

  // Serial monitor
  elements.sendCommandBtn.addEventListener('click', sendManualCommand);
  elements.commandInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendManualCommand();
  });
  elements.clearLogBtn.addEventListener('click', clearLog);
}

/**
 * Set up serial connection callbacks
 */
function setupSerialCallbacks() {
  serial.onConnect = (info) => {
    state.connected = true;
    updateConnectionUI();
    addToLog('Connected to Arduino', 'system');
    // Request initial state
    setTimeout(() => {
      sendCommand('PING');
      refreshSensors();
    }, 500);
  };

  serial.onDisconnect = () => {
    state.connected = false;
    updateConnectionUI();
    addToLog('Disconnected from Arduino', 'system');
    stopAutoRefresh();
  };

  serial.onReceive = (data) => {
    addToLog(data, 'received');
    parseResponse(data);
  };

  serial.onError = (error) => {
    addToLog(`Error: ${error.message}`, 'error');
  };
}

/**
 * Connect to Arduino
 */
async function connect() {
  try {
    elements.connectBtn.disabled = true;
    elements.connectBtn.textContent = 'Connecting...';
    await serial.connect(9600);
  } catch (error) {
    showError(error.message);
    elements.connectBtn.disabled = false;
    elements.connectBtn.textContent = 'Connect';
  }
}

/**
 * Disconnect from Arduino
 */
async function disconnect() {
  try {
    await serial.disconnect();
  } catch (error) {
    showError(error.message);
  }
}

/**
 * Send a command to Arduino
 */
async function sendCommand(command) {
  if (!state.connected) {
    showError('Not connected to Arduino');
    return;
  }

  try {
    addToLog(command, 'sent');
    await serial.sendCommand(command);
  } catch (error) {
    showError(`Failed to send command: ${error.message}`);
  }
}

/**
 * Parse response from Arduino
 */
function parseResponse(data) {
  const parts = data.split(':');
  const type = parts[0];

  switch (type) {
    case 'OK':
      handleOKResponse(parts.slice(1));
      break;
    case 'DATA':
      handleDataResponse(parts.slice(1));
      break;
    case 'ERROR':
      showError(`Arduino error: ${parts.slice(1).join(':')}`);
      break;
    case 'PONG':
      // Connection confirmed
      break;
    case 'INFO':
      addToLog(`Arduino info: ${parts.slice(1).join(':')}`, 'system');
      break;
  }
}

/**
 * Handle OK responses
 */
function handleOKResponse(parts) {
  const command = parts[0];

  switch (command) {
    case 'LED':
      const led = parts[1];
      const ledState = parts[2] === 'ON';
      if (led === 'RED') {
        state.ledRed = ledState;
        updateLEDUI('RED', ledState);
      } else if (led === 'BLUE') {
        state.ledBlue = ledState;
        updateLEDUI('BLUE', ledState);
      }
      break;
    case 'RGB':
      state.rgb = { r: parseInt(parts[1]), g: parseInt(parts[2]), b: parseInt(parts[3]) };
      updateRGBUI();
      break;
    case 'BUZZER':
      if (parts[1] === 'ON' || parts[1] === 'TONE') {
        state.buzzerOn = true;
      } else if (parts[1] === 'OFF') {
        state.buzzerOn = false;
      }
      updateBuzzerUI();
      break;
    case 'IR':
      if (parts[1] === 'CLEARED') {
        state.lastIR = '0x0';
        updateIRUI();
      }
      break;
  }
}

/**
 * Handle DATA responses
 */
function handleDataResponse(parts) {
  const dataType = parts[0];

  switch (dataType) {
    case 'DHT':
      state.sensors.dht.temp = parseFloat(parts[1]);
      state.sensors.dht.humidity = parseFloat(parts[2]);
      updateSensorUI('dht');
      break;
    case 'LM35':
      state.sensors.lm35 = parseFloat(parts[1]);
      updateSensorUI('lm35');
      break;
    case 'LDR':
      state.sensors.ldr = parseInt(parts[1]);
      updateSensorUI('ldr');
      break;
    case 'POT':
      state.sensors.pot = parseInt(parts[1]);
      updateSensorUI('pot');
      break;
    case 'ALL':
      try {
        const jsonStr = parts.slice(1).join(':');
        const data = JSON.parse(jsonStr);
        if (data.dht) {
          state.sensors.dht.temp = data.dht.t;
          state.sensors.dht.humidity = data.dht.h;
        }
        state.sensors.lm35 = data.lm35;
        state.sensors.ldr = data.ldr;
        state.sensors.pot = data.pot;
        updateAllSensorsUI();
      } catch (e) {
        console.error('Failed to parse sensor data:', e);
      }
      break;
    case 'BUTTON':
      if (parts[1] === 'B1') {
        state.buttons.b1 = parts[2] === '1';
      } else if (parts[1] === 'B2') {
        state.buttons.b2 = parts[2] === '1';
      } else {
        state.buttons.b1 = parts[1] === '1';
        state.buttons.b2 = parts[2] === '1';
      }
      updateButtonUI();
      break;
    case 'IR':
      state.lastIR = parts[1];
      updateIRUI();
      break;
    case 'LED':
      const led = parts[1];
      const ledState = parts[2] === 'ON';
      if (led === 'RED') state.ledRed = ledState;
      else if (led === 'BLUE') state.ledBlue = ledState;
      updateLEDUI(led, ledState);
      break;
    case 'BUZZER':
      state.buzzerOn = parts[1] === 'ON';
      updateBuzzerUI();
      break;
  }
}

// ===== LED Functions =====

function toggleLED(led) {
  sendCommand(`LED:${led}:TOGGLE`);
}

function updateLEDUI(led, isOn) {
  if (led === 'RED') {
    elements.ledRedIndicator.className = isOn
      ? 'w-4 h-4 rounded-full bg-red-500 shadow-lg shadow-red-500/50'
      : 'w-4 h-4 rounded-full bg-gray-600';
    elements.ledRedBtn.textContent = isOn ? 'Turn Off' : 'Turn On';
  } else if (led === 'BLUE') {
    elements.ledBlueIndicator.className = isOn
      ? 'w-4 h-4 rounded-full bg-blue-500 shadow-lg shadow-blue-500/50'
      : 'w-4 h-4 rounded-full bg-gray-600';
    elements.ledBlueBtn.textContent = isOn ? 'Turn Off' : 'Turn On';
  }
}

// ===== RGB Functions =====

function handleRGBSliderChange() {
  const r = parseInt(elements.rgbRSlider.value);
  const g = parseInt(elements.rgbGSlider.value);
  const b = parseInt(elements.rgbBSlider.value);

  elements.rgbRValue.textContent = r;
  elements.rgbGValue.textContent = g;
  elements.rgbBValue.textContent = b;

  updateRGBPreview(r, g, b);
  sendRGBCommand(r, g, b);
}

function updateRGBPreview(r, g, b) {
  elements.rgbPreview.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
  elements.rgbPreview.style.boxShadow = `0 0 20px rgba(${r}, ${g}, ${b}, 0.5)`;
}

function sendRGBCommand(r, g, b) {
  // Throttle RGB commands to prevent serial buffer overflow when dragging sliders
  if (rgbThrottleTimer) {
    clearTimeout(rgbThrottleTimer);
  }
  rgbThrottleTimer = setTimeout(() => {
    sendCommand(`RGB:${r}:${g}:${b}`);
    rgbThrottleTimer = null;
  }, 50); // 50ms throttle
}

function updateRGBUI() {
  const { r, g, b } = state.rgb;
  elements.rgbRSlider.value = r;
  elements.rgbGSlider.value = g;
  elements.rgbBSlider.value = b;
  elements.rgbRValue.textContent = r;
  elements.rgbGValue.textContent = g;
  elements.rgbBValue.textContent = b;
  updateRGBPreview(r, g, b);
}

// ===== Buzzer Functions =====

function toggleBuzzer() {
  sendCommand(state.buzzerOn ? 'BUZZER:OFF' : 'BUZZER:ON');
}

function handleBuzzerFreqChange() {
  const freq = elements.buzzerFreqSlider.value;
  elements.buzzerFreqValue.textContent = freq;
  state.buzzerFreq = parseInt(freq);

  if (state.buzzerOn) {
    // Throttle buzzer commands to prevent serial buffer overflow
    if (buzzerThrottleTimer) {
      clearTimeout(buzzerThrottleTimer);
    }
    buzzerThrottleTimer = setTimeout(() => {
      sendCommand(`BUZZER:TONE:${freq}`);
      buzzerThrottleTimer = null;
    }, 50);
  }
}

function updateBuzzerUI() {
  elements.buzzerToggle.textContent = state.buzzerOn ? '🔊 On' : '🔇 Off';
  elements.buzzerToggle.className = state.buzzerOn
    ? 'w-full py-2 px-4 bg-yellow-600 hover:bg-yellow-700 rounded-lg font-medium transition-colors'
    : 'w-full py-2 px-4 bg-gray-600 hover:bg-gray-700 rounded-lg font-medium transition-colors';
}

// ===== Sensor Functions =====

function refreshSensors() {
  sendCommand('SENSOR:ALL');
  sendCommand('BUTTON:STATUS');
  sendCommand('IR:LAST');
}

function toggleAutoRefresh() {
  state.autoRefresh = elements.autoRefreshToggle.checked;
  if (state.autoRefresh) {
    startAutoRefresh();
  } else {
    stopAutoRefresh();
  }
}

function startAutoRefresh() {
  if (state.autoRefreshInterval) return;
  state.autoRefreshInterval = setInterval(() => {
    if (state.connected) {
      refreshSensors();
    }
  }, 1000);
}

function stopAutoRefresh() {
  if (state.autoRefreshInterval) {
    clearInterval(state.autoRefreshInterval);
    state.autoRefreshInterval = null;
  }
  elements.autoRefreshToggle.checked = false;
  state.autoRefresh = false;
}

function updateSensorUI(sensor) {
  switch (sensor) {
    case 'dht':
      elements.dhtTemp.textContent = state.sensors.dht.temp !== null
        ? `${state.sensors.dht.temp.toFixed(1)}°C`
        : '--';
      elements.dhtHumidity.textContent = state.sensors.dht.humidity !== null
        ? `${state.sensors.dht.humidity.toFixed(1)}%`
        : '--';
      break;
    case 'lm35':
      elements.lm35Temp.textContent = state.sensors.lm35 !== null
        ? `${state.sensors.lm35.toFixed(1)}°C`
        : '--';
      break;
    case 'ldr':
      elements.ldrValue.textContent = state.sensors.ldr !== null
        ? state.sensors.ldr
        : '--';
      break;
    case 'pot':
      elements.potValue.textContent = state.sensors.pot !== null
        ? state.sensors.pot
        : '--';
      break;
  }
}

function updateAllSensorsUI() {
  updateSensorUI('dht');
  updateSensorUI('lm35');
  updateSensorUI('ldr');
  updateSensorUI('pot');
}

// ===== Button & IR Functions =====

function updateButtonUI() {
  elements.button1Status.className = state.buttons.b1
    ? 'w-6 h-6 rounded-full bg-green-500 shadow-lg shadow-green-500/50'
    : 'w-6 h-6 rounded-full bg-gray-600';
  elements.button2Status.className = state.buttons.b2
    ? 'w-6 h-6 rounded-full bg-green-500 shadow-lg shadow-green-500/50'
    : 'w-6 h-6 rounded-full bg-gray-600';
}

function updateIRUI() {
  elements.lastIRCode.textContent = state.lastIR;
}

// ===== Serial Monitor Functions =====

function addToLog(message, type = 'info') {
  const entry = {
    timestamp: new Date().toLocaleTimeString(),
    message,
    type
  };

  serialLog.push(entry);
  if (serialLog.length > MAX_LOG_ENTRIES) {
    serialLog.shift();
  }

  renderLog();
}

function renderLog() {
  const colors = {
    sent: 'text-blue-400',
    received: 'text-green-400',
    error: 'text-red-400',
    system: 'text-yellow-400',
    info: 'text-gray-400'
  };

  const prefixes = {
    sent: '→',
    received: '←',
    error: '✗',
    system: '●',
    info: '○'
  };

  elements.serialMonitor.innerHTML = serialLog.map(entry => `
    <div class="${colors[entry.type]}">
      <span class="text-gray-500">[${entry.timestamp}]</span>
      ${prefixes[entry.type]} ${escapeHtml(entry.message)}
    </div>
  `).join('');

  // Scroll to bottom
  elements.serialMonitor.scrollTop = elements.serialMonitor.scrollHeight;
}

function clearLog() {
  serialLog.length = 0;
  elements.serialMonitor.innerHTML = '';
}

function sendManualCommand() {
  const command = elements.commandInput.value.trim();
  if (command) {
    sendCommand(command);
    elements.commandInput.value = '';
  }
}

// ===== UI Helper Functions =====

function updateConnectionUI() {
  if (state.connected) {
    elements.connectBtn.classList.add('hidden');
    elements.disconnectBtn.classList.remove('hidden');
    elements.connectionStatus.textContent = 'Connected';
    elements.statusDot.className = 'w-3 h-3 rounded-full bg-green-500 animate-pulse';
    enableControls(true);
  } else {
    elements.connectBtn.classList.remove('hidden');
    elements.connectBtn.disabled = false;
    elements.connectBtn.textContent = 'Connect';
    elements.disconnectBtn.classList.add('hidden');
    elements.connectionStatus.textContent = 'Disconnected';
    elements.statusDot.className = 'w-3 h-3 rounded-full bg-red-500';
    enableControls(false);
  }
}

function enableControls(enabled) {
  const controls = [
    elements.ledRedBtn,
    elements.ledBlueBtn,
    elements.rgbRSlider,
    elements.rgbGSlider,
    elements.rgbBSlider,
    elements.buzzerToggle,
    elements.buzzerFreqSlider,
    elements.buzzerBeepBtn,
    elements.refreshSensorsBtn,
    elements.autoRefreshToggle,
    elements.clearIRBtn,
    elements.commandInput,
    elements.sendCommandBtn
  ];

  controls.forEach(el => {
    if (el) el.disabled = !enabled;
  });
}

function showError(message) {
  // Create toast notification
  const toast = document.createElement('div');
  toast.className = 'fixed bottom-4 right-4 bg-red-600 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-fade-in';
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('animate-fade-out');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);
