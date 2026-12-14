import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ArenaDrive,ARENA,createCourse} from '../arena-physics.js';
import {createDextronCourse} from '../dextron.js';
import {makeArenaLights,prepareCalibrationPose} from '../arena-calibration.js';
import {DEFAULTS,SketchRuntime,STYLES} from './runtime.js';
import {validate} from './validate.js';

const standard=createCourse();
const example=name=>readFileSync(new URL('./'+name+'.ino',import.meta.url),'utf8');
const serial=r=>r.board.drainSerial().chunks.map(c=>c.text).join('');
const config=(source,style='black-solid',options={})=>{
  const drive=new ArenaDrive(style==='dextron'?createDextronCourse():standard);
  if(style==='dextron') prepareCalibrationPose(drive);
  const {x,z,heading}=drive;
  return {source,style,pose:{x,z,heading},lights:makeArenaLights(),config:{...DEFAULTS,...options}};
};
const run=(source,style,options)=>new SketchRuntime(config(source,style,options));
const tick=(r,ms,batch=33)=>{
  for(let i=0;i<ms;i+=batch) r.tick(Math.min(batch,ms-i));
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const motorSetup=example('motor-test').split('void setup()')[0];

test('sensor logger prints five analog readings per row and leaves the motors in standby',()=>{
  const r=run(example('sensor-logger'),'black-solid',{sensor:'analog'});
  const initial=r.snapshot();
  tick(r,600);
  const [header,...rows]=serial(r).trim().split('\n');
  assert.equal(header,'ms,S0,S1,S2,S3,S4');
  assert.equal(rows.length,2);
  const [first,second]=rows.map(row=>{
    assert.match(row,/^\d+(,\d+){5}$/);
    return row.split(',').map(Number);
  });
  const interval=second[0]-first[0];
  assert.ok(interval>=500&&interval<=505);
  assert.deepEqual(first.slice(1),initial.sensors.map(sensor=>sensor.raw));
  assert.ok(first[3]<first[1]&&first[3]<first[5]);
  assert.ok(r.board.motors().every(motor=>motor.state==='Standby'));
  assert.equal(distance(initial,r.drive),0);
});

test('zero sketch motor output leaves the car still on every course including Dextron',()=>{
  for(const style of STYLES){
    const r=run('void setup() {} void loop() { delay(10); }',style);
    const initial=r.snapshot();
    tick(r,2000);
    assert.equal(distance(initial,r.drive),0);
    assert.equal(r.drive.heading,initial.heading);
    assert.equal(r.state,'running-loop');
  }
});

test('PWM, reverse, differential drive and standby determine motion through delay',()=>{
  const r=run(example('motor-test'));
  const initial=r.snapshot();
  tick(r,600);
  assert.ok(distance(initial,r.drive)>.17);
  assert.equal(r.state,'running-setup');
  assert.equal(r.drive.left,130/255*.6);
  tick(r,200);
  assert.equal(r.drive.left,0);
  tick(r,400);
  assert.equal(r.drive.left,-130/255*.6);
  const heading=r.drive.heading;
  tick(r,500);
  assert.equal(r.drive.left,-r.drive.right);
  assert.ok(r.drive.heading>heading);
  tick(r,400);
  assert.equal(r.drive.left,0);
  assert.equal(r.board.motors()[0].state,'Standby');
  assert.match(serial(r),/Forward\nStop\nReverse\nTurn in place\nStandby/);
});

test('external wheel motion signs are consistent for forward, reverse and each turn',()=>{
  for(const [left,right,xSign,headingSign] of [[.3,.3,1,0],[-.3,-.3,-1,0],[0,.3,1,-1],[.3,0,1,1],[.3,-.3,0,1]]){
    const drive=new ArenaDrive(standard);
    Object.assign(drive,{x:0,z:0,heading:0});
    drive.integrateWheels(.2,left,right);
    assert.equal(Math.sign(drive.x),xSign);
    assert.ok(Math.abs(drive.heading-(left-right)/ARENA.wheelTrack*.2)<1e-10);
    assert.equal(Math.sign(drive.heading),headingSign);
  }
});

test('busy millis polling crosses unsigned wrap and retains setup state through pause and drag',()=>{
  const source=motorSetup+`
    int setups=0, completed=0;
    void setup() {
      setups++;
      motorSetup();
      wheels(100,100);
      unsigned long start=millis();
      while ((unsigned long)(millis()-start)<30UL) {}
      completed=1;
      wheels(0,0);
    }
    void loop() { delay(20); }
  `;
  const r=run(source);
  r.board.now=0xffffffff-10;
  r.watches=['setups','completed'];
  tick(r,15);
  r.pause();
  const time=r.board.now;
  r.setPose({x:-2,z:1.9,heading:0});
  tick(r,100);
  assert.equal(r.board.now,time);
  assert.deepEqual(r.snapshot().watches.map(w=>w.value),[1,0]);
  assert.equal(r.drive.x,-2);
  r.resume();
  tick(r,30);
  assert.equal(r.state,'running-loop');
  assert.deepEqual(r.snapshot().watches.map(w=>w.value),[1,1]);
  const fresh=run(source);
  assert.equal(fresh.vm.watch(['setups'])[0].value,0);
  tick(fresh,80);
  assert.equal(fresh.vm.watch(['setups'])[0].value,1);
});

test('straight-line code on Dextron gets no steering assistance and stops at the boundary',()=>{
  const r=run(motorSetup+'void setup(){motorSetup();wheels(255,255);} void loop(){delay(10);}','dextron');
  tick(r,30); // Observe after sequential GPIO writes in setup have completed.
  assert.equal(r.drive.left,r.drive.right);
  const heading=r.drive.heading;
  tick(r,10000,100);
  assert.equal(r.drive.heading,heading);
  assert.equal(r.state,'boundary');
  assert.equal(r.drive.left,0);
  assert.equal(r.drive.laps,0);
});

test('dark-only code starts immediately and can fail on an inverse section',()=>{
  const r=run(example('digital-follower'),'combined');
  const {heading}=r.drive;
  tick(r,1000);
  assert.equal(r.state,'running-loop');
  assert.ok(r.drive.left>0&&r.drive.right>0);
  assert.ok(Math.abs(r.drive.heading-heading)<.05);
  r.pause();
  const p=r.drive.course.points.find(p=>p.x<-1&&p.z<-1);
  const hit=r.drive.course.nearest(p.x,p.z);
  r.setPose({x:p.x-Math.cos(hit.heading)*ARENA.sensorAhead,z:p.z-Math.sin(hit.heading)*ARENA.sensorAhead,heading:hit.heading});
  r.resume();
  tick(r,35);
  assert.equal(r.board.samples[2].detected,false);
  assert.ok(r.board.samples.filter(s=>s.detected).length>=3);
});

test('analog feeds raw readings and digital analogRead exposes rails through lighting changes',()=>{
  const source='int reading; void setup(){} void loop(){reading=analogRead(27);delay(1);}';
  const digital=run(source,undefined,{sensor:'digital'});
  const analog=run(source,undefined,{sensor:'analog'});
  tick(digital,10); tick(analog,10);
  let value=r=>r.vm.watch(['reading'])[0].value;
  assert.equal(value(digital),0);
  assert.ok(value(analog)>0&&value(analog)<2400);
  const previous=value(analog);
  for(const r of [digital,analog]){
    r.setLighting(r.lights.map(light=>({...light,intensity:3,ir:1})));
    tick(r,10);
    assert.equal(r.state,'running-loop');
  }
  assert.equal(value(digital),4095);
  assert.ok(value(analog)>previous);
});

test('setup calibration executes source and measures contrast in place',()=>{
  const r=run(example('spin-calibration'),undefined,{sensor:'analog'});
  const initial=r.snapshot();
  tick(r,1500);
  assert.equal(distance(initial,r.drive),0);
  assert.ok(r.drive.heading-initial.heading>2);
  tick(r,1950);
  assert.equal(r.state,'running-loop');
  assert.equal(r.vm.watch(['calibrated'])[0].value,1);
  assert.ok(r.vm.watch(['threshold[2]'])[0].value>2000);
  assert.match(serial(r),/Calibration complete/);
  const saturated=run(example('spin-calibration'),undefined,{sensor:'analog'});
  saturated.setLighting(saturated.lights.map(light=>({...light,intensity:3,ir:1})));
  tick(saturated,3500);
  assert.equal(saturated.vm.watch(['calibrated'])[0].value,0);
  assert.match(serial(saturated),/Insufficient contrast/);
  assert.equal(saturated.drive.left,0);
});

test('button calibration is opt-in and CAL2 starts the follower afterward',()=>{
  const r=run(example('button-calibration'),undefined,{sensor:'analog'});
  tick(r,100);
  assert.equal(r.vm.watch(['calibrated'])[0].value,0);
  r.setButton(0,true);
  tick(r,100);
  r.setButton(0,false);
  tick(r,3400);
  assert.equal(r.vm.watch(['calibrated','enabled'])[0].value,1);
  assert.equal(r.vm.watch(['enabled'])[0].value,0);
  r.setButton(1,true);
  tick(r,70);
  assert.equal(r.vm.watch(['enabled'])[0].value,1);
  r.stop();
  assert.deepEqual(r.board.buttons,[false,false]);
});

test('legacy channel routing differs from modern pin routing and mismatches get a location',()=>{
  const code=motorSetup.replace('ledcAttach(PWMA, 5000, 8);','ledcSetup(0, 5000, 8); ledcAttachPin(PWMA,0);')
    .replace('ledcAttach(PWMB, 5000, 8);','ledcSetup(1, 5000, 8); ledcAttachPin(PWMB,1);')
    .replace('ledcWrite(PWMA,','ledcWrite(0,').replace('ledcWrite(PWMB,','ledcWrite(1,')+
    'void setup(){motorSetup();wheels(100,50);} void loop(){delay(10);}';
  const r=run(code,undefined,{profile:'2.x'});
  tick(r,50);
  assert.equal(r.board.duty(2),100/255);
  assert.equal(r.board.duty(19),50/255);
  assert.throws(()=>validate(code,'3.x'),error=>error.line>1&&/2\.x/.test(error.message));
  assert.throws(()=>validate(example('motor-test'),'2.x'),/3\.x/);
});

test('invalid expressions, preprocessor features and dead unsupported code fail validation',()=>{
  for(const [source,expected] of [
    ['#include <Wire.h>\nvoid setup(){} void loop(){}',/library/],
    ['#define F(x) x\nvoid setup(){} void loop(){}',/preprocessor/],
    ['void setup(){if(false) WiFi.begin();} void loop(){}',/Unsupported|Expected/],
    ['void setup(){if(false) unknown();} void loop(){}',/undefined function/],
    ['void setup(){int i=0; int k=i++ + i;} void loop(){}',/conflicting/],
    ['void setup(){int *p;} void loop(){}',/identifier/],
    ['void setup(){break;} void loop(){}',/inside a loop/]
  ]) assert.throws(()=>validate(source),error=>error.line>=1&&error.column>=1&&expected.test(error.message));
});

test('scope, static lifetime, casts, arrays, precedence and short circuit control evaluation',()=>{
  const r=run(`
    #define N (2+1)
    int out[N], calls;
    int helper(int);
    void setup() {
      int x=8;
      { int x=2; out[0]=x; }
      out[1] = -x/3;
      out[2] = false && 1/0 ? 99 : helper(4);
    }
    int helper(int v) { static int total=0; total+=v; return total; }
    void loop(){
      if(calls==0) {
        int k=0;
        do { k++; } while(k<2);
        for(int i=0;i<3;i++) { if (i==1) continue; k+=i; }
        calls=helper(k);
      }
      delay(2);
    }
  `);
  tick(r,50);
  assert.deepEqual(r.vm.watch(['out[0]','out[1]','out[2]','calls']).map(v=>v.value),[2,-2,4,8]);
});

test('runtime errors stop the car and retain a source location and outputs',()=>{
  const r=run(motorSetup+`void setup(){motorSetup();wheels(160,160);delay(15);}
    void loop(){ int samples[1]={1}; int value=samples[2]; }`);
  assert.throws(()=>tick(r,100),e=>e.line>1&&/Array index/.test(e.message));
  assert.equal(r.state,'error');
  assert.equal(r.drive.left,0);
  assert.ok(r.board.motors()[0].duty>0);
});

test('infinite serial loop yields and the output buffer stays bounded',()=>{
  const r=run('void setup(){while(true) Serial.println("<img src=x>");} void loop(){}');
  tick(r,400);
  const output=r.board.drainSerial();
  assert.ok(output.chunks.length<=2000);
  assert.ok(output.dropped>0);
  assert.equal(r.state,'running-setup');
  r.pause(); tick(r,100); assert.equal(r.board.now,400);
  r.stop(); assert.equal(r.state,'stopped');
});

test('tick batch size and playback delivery do not change simulated states at equal times',()=>{
  const states=[16,32,64].map(batch=>{
    const r=run(example('motor-test'));
    tick(r,1100,batch);
    r.setLighting(r.lights.map(l=>({...l,ir:.7})));
    tick(r,550,batch);
    return r.snapshot();
  });
  assert.deepEqual(states[0],states[1]);
  assert.deepEqual(states[0],states[2]);
});

test('BluetoothSerial commands reach the submitted sketch and change motor outputs',()=>{
  const source='#include <BluetoothSerial.h>\nBluetoothSerial carLink;\n'+motorSetup+
    'void setup(){motorSetup();carLink.begin("Race car");} '+
    'void loop(){if(carLink.hasClient() && carLink.available()){int next=carLink.peek(); char command=carLink.read(); '+
    'if(next==command && command==\'F\') wheels(100,100); else wheels(0,0); carLink.print(command); carLink.println(" OK");} delay(5);}';
  const r=run(source);
  assert.equal(r.setBluetoothConnection(true),false);
  tick(r,30);
  assert.deepEqual(r.snapshot().bluetooth,{name:'Race car',connected:false,queued:0});
  assert.equal(r.sendBluetooth('F'),0);
  assert.equal(r.setBluetoothConnection(true),true);
  const initial=r.snapshot();
  assert.equal(r.sendBluetooth('F'),1);
  tick(r,200);
  assert.ok(distance(r.drive,initial)>.04);
  assert.equal(r.board.bluetooth.drain().text,'F OK\r\n');
  assert.equal(r.sendBluetooth('S'),1);
  tick(r,40);
  assert.equal(r.drive.left,0);
  assert.equal(r.board.bluetooth.drain().text,'S OK\r\n');
  r.setBluetoothConnection(false);
  assert.equal(r.snapshot().bluetooth.connected,false);
});

test('BluetoothSerial rejects unknown methods at validation and resets on end',()=>{
  assert.throws(()=>validate('BluetoothSerial bt; void setup(){} void loop(){}'),/Add #include/);
  assert.throws(()=>validate('#include <BluetoothSerial.h>\nBluetoothSerial bt; void setup(){bt.discover();} void loop(){}'),
    error=>error.line===2&&/Unsupported BluetoothSerial method discover/.test(error.message));
  const r=run('#include "BluetoothSerial.h"\nBluetoothSerial bt; void setup(){bt.begin();delay(100);bt.end();} void loop(){}');
  tick(r,30);
  assert.equal(r.setBluetoothConnection(true),true);
  assert.equal(r.sendBluetooth('go'),2);
  tick(r,100);
  assert.deepEqual(r.snapshot().bluetooth,{name:null,connected:false,queued:0});
});

test('PID tuning sketch reads sensor arrays by pointer, updates a reference and scans Bluetooth lines',()=>{
  const r=run(String.raw`
    #include <BluetoothSerial.h>
    BluetoothSerial SerialBT;
    float Kp = 50, Ki = 0, Kd = 20;
    int motorSpeed = 180, conversions = 0;
    bool detected = false;
    void sample(int* values) { values[0] = digitalRead(27); }
    void detect(const int* values, bool& found) { found = values[0] == LOW; }
    void setup() { SerialBT.begin("PID"); }
    void loop() {
      int readings[1];
      sample(readings);
      detect(readings, detected);
      if (SerialBT.available()) {
        String input = SerialBT.readStringUntil('\n');
        float p, i, d;
        int speed;
        conversions = sscanf(input.c_str(), "%f %f %f %d", &p, &i, &d, &speed);
        if (conversions == 4) {
          Kp = p; Ki = i; Kd = d; motorSpeed = constrain(speed, 0, 255);
        }
        Serial.println(conversions == 4 ? "Updated values" : "Invalid values");
      }
      delay(10);
    }
  `);
  const watch=()=>r.vm.watch(['detected','Kp','Ki','Kd','motorSpeed','conversions']).map(item=>item.value);
  tick(r,50);
  assert.equal(r.setBluetoothConnection(true),true);
  r.sendBluetooth('55 .25');
  tick(r,40);
  assert.deepEqual(watch(),[1,50,0,20,180,0]);
  r.sendBluetooth(' 1.8e1 150\n');
  tick(r,50);
  assert.deepEqual(watch(),[1,55,.25,18,150,4]);
  assert.match(serial(r),/Updated values/);
  r.sendBluetooth('65 invalid\n');
  tick(r,40);
  assert.deepEqual(watch(),[1,55,.25,18,150,1]);
  assert.match(serial(r),/Invalid values/);
});

test('array parameters retain bounds and sscanf checks destination types',()=>{
  const r=run('void writeSample(int values[]) { values[1]=42; } void setup(){int x[1];writeSample(x);} void loop(){}');
  assert.throws(()=>tick(r,50),/Array index 1 is outside/);
  assert.throws(()=>validate('void setup(){int x; sscanf("0.5", "%f", &x);} void loop(){}'),/needs a float/);
  assert.throws(()=>validate('void setup(){int x; sscanf("abc", "%s", &x);} void loop(){}'),/supports up to 32/);
});
