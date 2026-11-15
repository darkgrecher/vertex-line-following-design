import {fail} from './syntax.js';
import {checked,convert,floating} from './types.js';
import {INPUT,INPUT_PULLUP,OUTPUT} from './api-spec.js';
import {BluetoothLink} from './bluetooth.js';

export const SENSORS = [25,26,27,14,12];
export const BUTTONS = [32,33];
export const MOTORS = [[2,4,16],[19,18,5]];
export const STANDBY = 17;
const pins = [0,1,2,3,4,5,12,13,14,15,16,17,18,19,21,22,23,25,26,27,32,33,34,35,36,39];
const inputs = new Set([34,35,36,39,...SENSORS,...BUTTONS]);
const noPullup = [34,35,36,39];
const modeNames=new Map([[INPUT,'INPUT'],[INPUT_PULLUP,'INPUT_PULLUP'],[OUTPUT,'OUTPUT']]);

function formatPrint(call, args, newline) {
  const [value, format] = args;
  const type = call.args[0]?.type;
  let text = '';
  if (type === 'text') {
    if (args.length > 1) fail(call.at,'A string takes only one argument.');
    text = value;
  } else if (type === 'char' && format === undefined) {
    text = String.fromCharCode(value & 255);
  } else if (type && floating(type)) {
    const precision = format ?? 2;
    if (!Number.isInteger(precision) || precision < 0 || precision > 12) fail(call.at,'Floating print precision must be 0 to 12.');
    text = value.toFixed(precision);
  } else if (type) {
    if (format !== undefined && ![2,8,10,16].includes(format)) fail(call.at,'Supported integer print bases are BIN, OCT, DEC and HEX.');
    text = (format && format !== 10 ? value >>> 0 : value).toString(format ?? 10).toUpperCase();
  }
  return newline ? text + '\n' : text;
}

export class VirtualBoard {
  constructor(config) {
    this.config=config;
    this.now=0;
    this.modes=new Map();
    this.levels=new Map();
    this.pwm=new Map();
    this.channels=new Map();
    this.buttons=[false,false];
    this.samples=[];
    this.resolution=12;
    this.serial=[];
    this.serialLength=0;
    this.serialDropped=0;
    this.bluetooth=new BluetoothLink();
  }
  pin(arg,at,output=false) {
    if(!pins.includes(arg)) fail(at,'GPIO '+arg+' is outside the supported ESP32 pin map.');
    if(output&&inputs.has(arg)) fail(at,'GPIO '+arg+' is reserved for an input in this wiring.');
    return arg;
  }
  mode(pin) { return this.modes.get(pin)??INPUT; }
  level(pin) {
    if(this.mode(pin)===OUTPUT) return this.levels.get(pin)??0;
    const sensor=SENSORS.indexOf(pin),button=BUTTONS.indexOf(pin);
    if(sensor>=0) return this.samples[sensor]?.level??0;
    if(button>=0) return Number(!this.buttons[button]);
    return Number(this.mode(pin)===INPUT_PULLUP);
  }
  setSamples(raw) {
    this.samples=raw.map(value=>{
      const detected=value<this.config.threshold;
      const level=Number(this.config.darkHigh?detected:!detected);
      return {raw:value,detected,level};
    });
  }
  pwmSetup(freq,bits,at) {
    if(!Number.isInteger(freq)||freq<1||freq>1000000||!Number.isInteger(bits)||bits<1||bits>20) fail(at,'PWM needs a positive frequency up to 1 MHz and 1 to 20 resolution bits.');
    return {freq,bits,duty:0};
  }
  duty(pin) {
    const pwm=this.pwm.get(pin);
    return pwm?pwm.duty/(2**pwm.bits-1):this.mode(pin)===OUTPUT?this.level(pin):0;
  }
  motors() {
    const enabled=this.level(STANDBY)===1 && this.mode(STANDBY)===OUTPUT;
    return MOTORS.map(([pin,in1,in2],i)=>{
      const a=this.mode(in1)===OUTPUT?this.level(in1):0,b=this.mode(in2)===OUTPUT?this.level(in2):0;
      const duty=this.duty(pin), sign=(a-b)*this.config.polarity[i];
      const state=!enabled?'Standby':a===0&&b===0?'Stop':a===b||duty===0?'Brake':sign>0?'Forward':'Reverse';
      return {pin,duty,state,speed:enabled?sign*duty*this.config.maxSpeed:0};
    });
  }
  writeSerial(text) {
    if(this.serialLength+text.length>65536 || this.serial.length>=2000) this.serialDropped++;
    else {
      this.serial.push({time:this.now,text});
      this.serialLength+=text.length;
    }
    return text.length;
  }
  drainSerial() {
    const data={chunks:this.serial,dropped:this.serialDropped};
    this.serial=[]; this.serialLength=0; this.serialDropped=0;
    return data;
  }
  *readBluetoothString(terminator,at) {
    return yield* this.bluetooth.readStringUntil(convert(terminator,'u8',at),()=>this.now,at);
  }
  invoke(call,args) {
    const at=call.at;
    const [a,b,c,d,e]=args;
    if (call.bluetoothMethod) return this.invokeBluetooth(call,args);
    switch(call.name) {
      case 'pinMode': {
        this.pin(a,at,b===OUTPUT);
        if(!modeNames.has(b) || (b===INPUT_PULLUP&&noPullup.includes(a))) fail(at,'Unsupported mode for GPIO '+a+'.');
        this.pwm.delete(a);
        this.modes.set(a,b);
        return;
      }
      case 'digitalWrite':
        this.pin(a,at,true);
        if(this.mode(a)!==OUTPUT||this.pwm.has(a)) fail(at,'Set GPIO '+a+' to a digital OUTPUT before writing it.');
        this.levels.set(a,Number(b!==0));
        return;
      case 'digitalRead': return this.level(this.pin(a,at));
      case 'analogReadResolution':
        if(!Number.isInteger(a)||a<1||a>16) fail(at,'ADC resolution must be 1 to 16 bits.');
        this.resolution=a; return;
      case 'analogRead': {
        const index=SENSORS.indexOf(a);
        if(index<0) fail(at,'Analog input is only modeled for the five IR GPIOs.');
        const sample=this.samples[index];
        const raw=this.config.sensor==='analog'?sample.raw:4095*sample.level;
        const scale=2**(this.resolution-12);
        return raw===4095?2**this.resolution-1:Math.floor(raw*scale);
      }
      case 'analogWrite': {
        this.pin(a,at,true);
        if(!this.pwm.has(a)&&this.pwm.size>=16) fail(at,'All 16 modeled LEDC outputs are in use.');
        const pwm=this.pwm.get(a)??this.pwmSetup(1000,8,at);
        if(!Number.isInteger(b)||b<0||b>=2**pwm.bits) fail(at,'PWM duty is outside the configured resolution.');
        this.pwm.set(a,pwm);
        this.modes.set(a,OUTPUT);
        pwm.duty=b;
        return;
      }
      case 'ledcSetup':
        if(!Number.isInteger(a)||a<0||a>15) fail(at,'LEDC channel must be 0 to 15.');
        if(this.channels.has(a)) fail(at,'This simulator requires each LEDC channel to be set up once per run.');
        this.channels.set(a,this.pwmSetup(b,c,at)); return b;
      case 'ledcAttachPin':
        this.pin(a,at,true);
        if(!this.channels.has(b)) fail(at,'Call ledcSetup for channel '+b+' before attaching it.');
        this.pwm.set(a,this.channels.get(b)); this.modes.set(a,OUTPUT); return;
      case 'ledcAttach':
        this.pin(a,at,true);
        if(this.pwm.has(a)) fail(at,'GPIO '+a+' already has a PWM output.');
        if(this.pwm.size>=16) fail(at,'All 16 modeled LEDC outputs are in use.');
        this.pwm.set(a,this.pwmSetup(b,c,at)); this.modes.set(a,OUTPUT); return 1;
      case 'ledcWrite': {
        const legacy=this.config.profile==='2.x';
        const pwm=(legacy?this.channels:this.pwm).get(a);
        if(!pwm) fail(at,'Configure the LEDC '+(legacy?'channel':'pin')+' before writing it.');
        if(!Number.isInteger(b)||b<0||b>=2**pwm.bits) fail(at,'PWM duty is outside the configured resolution.');
        pwm.duty=b;
        return 1;
      }
      case 'millis': return this.now>>>0;
      case 'micros': return (this.now*1000)>>>0;
      case 'delay':
      case 'delayMicroseconds': {
        const duration=convert(a,'ulong',at);
        return {wake:this.now+Math.max(1,Math.ceil(duration/(call.name==='delay'?1:1000)))};
      }
      case 'min':
      case 'max':
      case 'constrain': {
        const x=convert(a,call.type,at),y=convert(b,call.type,at);
        if(call.name==='min') return Math.min(x,y);
        if(call.name==='max') return Math.max(x,y);
        const z=convert(c,call.type,at);
        if(y>z) fail(at,'constrain lower bound exceeds upper bound.');
        return Math.min(Math.max(x,y),z);
      }
      case 'abs': return checked(Math.abs(a),call.type,at);
      case 'map': {
        const [value,inLow,inHigh,outLow,outHigh]=[a,b,c,d,e].map(v=>BigInt(convert(v,'long',at)));
        if(inLow===inHigh) fail(at,'map input range must have nonzero width.');
        const tx=value-inLow,ty=outHigh-outLow,span=inHigh-inLow,product=tx*ty;
        const result=product/span+outLow;
        const fits=v=>v>=-2147483648n&&v<=2147483647n;
        if(![tx,ty,span,product,result].every(fits)) fail(at,'map signed 32-bit arithmetic overflow.');
        return Number(result);
      }
      case 'Serial.begin':
        if(!Number.isInteger(a)||a<=0) fail(at,'Serial baud rate must be a positive integer.');
        return;
      case 'Serial.print':
      case 'Serial.println':
        return this.writeSerial(formatPrint(call,args,call.name==='Serial.println'));
      case 'Serial.write':
        return this.writeSerial(typeof a==='string' ? a : String.fromCharCode(convert(a,'u8',at)));
      default: fail(at,'Unsupported Arduino API.');
    }
  }
  invokeBluetooth(call,args) {
    const link = this.bluetooth, [value] = args;
    switch (call.bluetoothMethod) {
      case 'begin': return link.begin(args,call.at);
      case 'end': link.setConnected(false); link.name = null; return;
      case 'available': return link.size;
      case 'read': return link.read(false);
      case 'peek': return link.read(true);
      case 'setTimeout':
        if(!Number.isInteger(value)||value<0||value>60000) fail(call.at,'Bluetooth timeout must be 0 to 60,000 milliseconds.');
        link.timeout=value;
        return;
      case 'connected':
        if (value !== undefined && value !== 0) fail(call.at,'Use connected() or connected(0) for an immediate Bluetooth state check.');
        return Number(link.connected);
      case 'hasClient': return Number(link.connected);
      case 'disconnect': {
        const wasConnected = link.connected;
        link.setConnected(false);
        return Number(wasConnected);
      }
      case 'print':
      case 'println': {
        const newline = call.bluetoothMethod === 'println';
        return link.write(formatPrint(call,args,false) + (newline ? '\r\n' : ''));
      }
      case 'write':
        return typeof value === 'string' ? link.write(value) : link.write(String.fromCharCode(convert(value,'u8',call.at)),1);
      default: fail(call.at,'Unsupported BluetoothSerial method.');
    }
  }
  pinSnapshot() {
    return [...new Set([...MOTORS.flat(),STANDBY,...SENSORS,...BUTTONS,...this.modes.keys()])].sort((a,b)=>a-b).map(pin=>({
      pin,mode:this.pwm.has(pin)?'PWM':modeNames.get(this.mode(pin)),level:this.pwm.has(pin)?null:this.level(pin),
      duty:this.pwm.has(pin)?this.duty(pin):null
    }));
  }
}
