/**
 * Web Serial API Module
 * Handles serial port connection, reading, and writing
 */

class SerialConnection {
  constructor() {
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.readableStreamClosed = null;
    this.writableStreamClosed = null;
    this.keepReading = false;
    this.onReceive = null;
    this.onConnect = null;
    this.onDisconnect = null;
    this.onError = null;
    this.inputBuffer = '';
  }

  /**
   * Check if Web Serial API is supported
   */
  static isSupported() {
    return 'serial' in navigator;
  }

  /**
   * Check if currently connected
   */
  isConnected() {
    return this.port !== null && this.reader !== null;
  }

  /**
   * Request and connect to a serial port
   * @param {number} baudRate - Baud rate (default 9600)
   */
  async connect(baudRate = 9600) {
    if (!SerialConnection.isSupported()) {
      throw new Error('Web Serial API is not supported in this browser. Please use Chrome or Edge.');
    }

    try {
      // Request port from user
      this.port = await navigator.serial.requestPort();

      // Open the port
      await this.port.open({ baudRate });

      // Set up writer
      const textEncoder = new TextEncoderStream();
      this.writableStreamClosed = textEncoder.readable.pipeTo(this.port.writable);
      this.writer = textEncoder.writable.getWriter();

      // Set up reader
      const textDecoder = new TextDecoderStream();
      this.readableStreamClosed = this.port.readable.pipeTo(textDecoder.writable);
      this.reader = textDecoder.readable.getReader();

      // Start reading
      this.keepReading = true;
      this.readLoop();

      // Notify connection
      if (this.onConnect) {
        this.onConnect(this.port.getInfo());
      }

      return true;
    } catch (error) {
      this.port = null;
      if (error.name === 'NotFoundError') {
        throw new Error('No port selected. Please select a port to connect.');
      }
      throw error;
    }
  }

  /**
   * Disconnect from the serial port
   */
  async disconnect() {
    this.keepReading = false;

    try {
      // Close reader
      if (this.reader) {
        await this.reader.cancel();
        await this.readableStreamClosed.catch(() => {});
        this.reader = null;
      }

      // Close writer
      if (this.writer) {
        await this.writer.close();
        await this.writableStreamClosed;
        this.writer = null;
      }

      // Close port
      if (this.port) {
        await this.port.close();
        this.port = null;
      }

      // Notify disconnection
      if (this.onDisconnect) {
        this.onDisconnect();
      }

      return true;
    } catch (error) {
      console.error('Error disconnecting:', error);
      this.port = null;
      this.reader = null;
      this.writer = null;
      throw error;
    }
  }

  /**
   * Send data to the serial port
   * @param {string} data - Data to send
   */
  async send(data) {
    if (!this.writer) {
      throw new Error('Not connected to any serial port.');
    }

    try {
      await this.writer.write(data);
      return true;
    } catch (error) {
      console.error('Error sending data:', error);
      throw error;
    }
  }

  /**
   * Send a command with newline terminator
   * @param {string} command - Command to send
   */
  async sendCommand(command) {
    return this.send(command + '\n');
  }

  /**
   * Continuous read loop
   */
  async readLoop() {
    while (this.keepReading && this.reader) {
      try {
        const { value, done } = await this.reader.read();

        if (done) {
          break;
        }

        if (value) {
          this.processIncomingData(value);
        }
      } catch (error) {
        if (this.keepReading) {
          console.error('Read error:', error);
          if (this.onError) {
            this.onError(error);
          }
          // Connection lost
          this.keepReading = false;
          if (this.onDisconnect) {
            this.onDisconnect();
          }
        }
        break;
      }
    }
  }

  /**
   * Process incoming data and split by newlines
   */
  processIncomingData(data) {
    this.inputBuffer += data;

    // Split by newlines
    const lines = this.inputBuffer.split('\n');

    // Keep the last incomplete line in the buffer
    this.inputBuffer = lines.pop() || '';

    // Process complete lines
    for (const line of lines) {
      const trimmedLine = line.trim();
      if (trimmedLine && this.onReceive) {
        this.onReceive(trimmedLine);
      }
    }
  }

  /**
   * Get list of available ports (requires user gesture)
   */
  async getPorts() {
    if (!SerialConnection.isSupported()) {
      return [];
    }
    return navigator.serial.getPorts();
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SerialConnection;
}
