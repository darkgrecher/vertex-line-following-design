import {fail} from './syntax.js';

const CAPACITY = 4096;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class BluetoothLink {
  constructor() {
    this.name = null;
    this.connected = false;
    this.input = new Uint8Array(CAPACITY);
    this.head = 0;
    this.size = 0;
    this.output = '';
    this.dropped = 0;
    this.timeout = 1000;
  }

  setConnected(connected) {
    if (typeof connected !== 'boolean') throw new Error('Invalid Bluetooth connection state.');
    if (connected && this.name === null) return false;
    this.connected = connected;
    if (!connected) {
      this.head = 0;
      this.size = 0;
    }
    return true;
  }

  receive(text) {
    if (typeof text !== 'string' || text.length > CAPACITY) throw new Error('Bluetooth input exceeds the message limit.');
    if (!this.connected) return 0;
    const bytes = encoder.encode(text);
    const count = Math.min(bytes.length, CAPACITY - this.size);
    for (let i = 0; i < count; i++) this.input[(this.head + this.size + i) % CAPACITY] = bytes[i];
    this.size += count;
    return count;
  }

  write(text, bytes = encoder.encode(text).length) {
    if (!this.connected) return 0;
    if (this.output.length + text.length > 65536) this.dropped++;
    else this.output += text;
    return bytes;
  }

  drain() {
    const data = {text: this.output, dropped: this.dropped};
    this.output = '';
    this.dropped = 0;
    return data;
  }

  snapshot() {
    return {name: this.name, connected: this.connected, queued: this.size};
  }

  begin(args, at) {
    const [name, master] = args;
    if (master) fail(at,'BluetoothSerial master mode requires a real Bluetooth peer. Use the Arena client with begin("name").');
    if (typeof name === 'string' && encoder.encode(name).length > 248) fail(at,'Bluetooth device name exceeds 248 bytes.');
    this.name = typeof name === 'string' && name ? name : 'ESP32';
    return 1;
  }

  read(peek) {
    if (!this.size) return -1;
    const byte = this.input[this.head];
    if (!peek) {
      this.head = (this.head + 1) % CAPACITY;
      this.size--;
    }
    return byte;
  }

  *readStringUntil(terminator, clock, at) {
    const bytes = [];
    let deadline = clock() + this.timeout;
    while (true) {
      const byte = this.read(false);
      if (byte === terminator) break;
      if (byte >= 0) {
        if (bytes.length >= CAPACITY) fail(at,'Bluetooth string exceeds 4,096 bytes.');
        bytes.push(byte);
        deadline = clock() + this.timeout;
        yield;
      } else {
        if (clock() >= deadline) break;
        yield {wake:clock()+1};
      }
    }
    return decoder.decode(Uint8Array.from(bytes));
  }
}
