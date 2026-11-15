import {ARENA,ArenaDrive,createCourse,surfaceAt} from '../arena-physics.js';
import {makeArenaLights,rawIR} from '../arena-calibration.js';
import {insideArena} from '../arena-placement.js';
import {createDextronCourse} from '../dextron.js';
import {validate} from './validate.js';
import {VirtualBoard} from './board.js';
import {Interpreter} from './interpreter.js';

export const STYLES=['dextron','combined','black-solid','black-dashed','white-solid','white-dashed'];
export const DEFAULTS={profile:'3.x',sensor:'digital',threshold:2400,darkHigh:false,maxSpeed:.6,polarity:[1,1]};
const validHeading=heading=>Number.isFinite(heading)&&Math.abs(heading)<1e9;

export class SketchRuntime {
  constructor({source, style, pose, lights, config}) {
    if(!STYLES.includes(style)) throw new Error('Unknown arena layout.');
    if(!pose || !insideArena(pose.x,pose.z)||!validHeading(pose.heading)) throw new Error('Sketch start must be on the arena.');
    this.config={...DEFAULTS,...config};
    const c=this.config;
    if(!['analog','digital'].includes(c.sensor)||!Number.isInteger(c.threshold)||c.threshold<0||c.threshold>4095||
      typeof c.darkHigh!=='boolean'||!(c.maxSpeed>=.05&&c.maxSpeed<=1.5)||!Array.isArray(c.polarity)||c.polarity.length!==2||
      !c.polarity.every(value=>value===1||value===-1)) throw new Error('Invalid virtual hardware settings.');
    this.board=new VirtualBoard(c);
    this.initial={style,pose:{...pose},config:{...c}};
    this.drive=new ArenaDrive(style==='dextron'?createDextronCourse():createCourse());
    this.drive.surfaceStyle=style;
    this.watches=[];
    this.events=[];
    this.eventsDropped=0;
    this.lights=makeArenaLights();
    this.setLighting(lights,false);
    this.initial.lights=this.lights;
    this.setPose(pose,false);
    const program=validate(source,c.profile);
    this.hasBluetooth=Boolean(program.bluetoothObject);
    this.vm=new Interpreter(program,this.board);
    this.state='running-setup';
    this.wake=0;
  }

  record(kind,value) {
    if(this.events.length===4096) { this.eventsDropped++; return; }
    this.events.push({time:this.board.now,kind,value});
  }
  setLighting(lights,record=true) {
    if(!Array.isArray(lights)||lights.length!==4||!lights.every(l=>l&&Number.isFinite(l.intensity)&&Number.isFinite(l.ir)&&l.intensity>=0&&l.intensity<=3&&l.ir>=0&&l.ir<=1)) throw new Error('Invalid arena lighting.');
    this.lights=this.lights.map((l,i)=>({...l,intensity:lights[i].intensity,ir:lights[i].ir}));
    if(record) this.record('lighting',this.lights);
    this.sample();
  }
  setButton(index,pressed) {
    if(![0,1].includes(index)||typeof pressed!=='boolean') throw new Error('Invalid simulated button event.');
    if(this.board.buttons[index]===pressed) return;
    this.board.buttons[index]=pressed;
    this.record('button',{index,pressed});
  }
  setBluetoothConnection(connected) {
    if (!this.hasBluetooth || !this.board.bluetooth.setConnected(connected)) return false;
    this.record('bluetooth-connection',connected);
    return true;
  }
  sendBluetooth(text) {
    if (!this.hasBluetooth || typeof text!=='string' || text.length>512) return 0;
    const accepted=this.board.bluetooth.receive(text);
    if (accepted) this.record('bluetooth-input',text);
    return accepted;
  }
  setPose(pose,record=true) {
    if(!pose||!insideArena(pose.x,pose.z)||!validHeading(pose.heading)) throw new Error('Position must be on the arena.');
    Object.assign(this.drive,{x:pose.x,z:pose.z,heading:pose.heading,left:0,right:0,progress:0,leftDistance:0,rightDistance:0});
    if(record) this.record('pose',{x:pose.x,z:pose.z,heading:pose.heading});
    this.sample();
  }
  sample() {
    const sensors=this.drive.readSensors();
    const raw=sensors.map((s,i)=>{
      const whiteLine=surfaceAt(s.x,s.z,this.drive.surfaceStyle).whiteLine;
      const brightness=insideArena(s.x,s.z)?(whiteLine?s.idealValue:1-s.idealValue):0;
      return rawIR(brightness,i,s.x,s.z,this.lights);
    });
    this.board.setSamples(raw);
    this.drive.sensors=sensors.map((s,i)=>({
      x:s.x,z:s.z,detected:this.board.samples[i].detected,level:this.board.samples[i].level,
      raw:this.config.sensor==='analog'?raw[i]:4095*this.board.samples[i].level
    }));
  }
  get running() { return this.state.startsWith('running-'); }
  pause() {
    if(this.running) { this.state='paused'; this.drive.left=0; this.drive.right=0; }
  }
  resume() {
    if(this.state==='paused') this.state='running-'+this.vm.phase;
  }
  stop(state='stopped') {
    this.state=state;
    this.drive.left=0; this.drive.right=0;
    this.setButton(0,false); this.setButton(1,false);
    this.board.bluetooth.setConnected(false);
  }
  tick(count) {
    for(let step=0;step<count&&this.running;step++) {
      if(this.board.now>=this.wake) {
        try {
          for(let op=0;op<128;op++) {
            const result=this.vm.execution.next();
            if(result.value?.wake!==undefined) {
              this.wake=result.value.wake;
              break;
            }
          }
        } catch(error) { this.stop('error'); throw error; }
      }
      this.state='running-'+this.vm.phase;
      const [left,right]=this.board.motors();
      const pose={x:this.drive.x,z:this.drive.z,heading:this.drive.heading,leftDistance:this.drive.leftDistance,rightDistance:this.drive.rightDistance};
      this.drive.integrateWheels(.001,left.speed,right.speed);
      this.board.now++;
      this.drive.time=this.board.now/1000;
      if(!insideArena(this.drive.x,this.drive.z)) {
        Object.assign(this.drive,pose);
        this.stop('boundary');
      }
      this.sample();
      const front=this.drive.sensors[2], hit=this.drive.course.nearest(front.x,front.z);
      this.drive.progress=hit&&hit.distance<.15?hit.s/this.drive.course.length:null;
    }
  }
  snapshot() {
    const {x,z,heading,left,right,leftDistance,rightDistance,time,progress,sensors}=this.drive;
    return {state:this.state,x,z,heading,left,right,leftDistance,rightDistance,time,progress,sensors,
      motors:this.board.motors(),pins:this.board.pinSnapshot(),watches:this.vm.watch(this.watches),
      bluetooth:this.hasBluetooth?this.board.bluetooth.snapshot():null};
  }
}
