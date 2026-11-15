import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourse,ArenaDrive} from './arena-physics.js';
import {createDextronCourse} from './dextron.js';
import {ADC_MAX,makeArenaLights,rawIR,SpinCalibration,prepareCalibrationPose} from './arena-calibration.js';

const standard=createCourse(),dextron=createDextronCourse();
function setup(style='combined',lights=makeArenaLights()){
const drive=new ArenaDrive(style==='dextron'?dextron:standard),calibration=new SpinCalibration();
drive.surfaceStyle=style;drive.signalMapper=(sample,i)=>calibration.map(sample,i,lights,style);drive.reset();prepareCalibrationPose(drive);
return {drive,calibration,lights};
}
function spin({drive,calibration},revision=0){calibration.begin(drive,revision);while(calibration.phase==='spinning')calibration.advance(drive,1/60);}

for(const style of ['combined','black-solid','black-dashed','white-solid','white-dashed','dextron'])test(`${style}: a full circle measures five real ranges without advancing the course`,()=>{
const state=setup(style),{drive,calibration}=state,{x,z,heading,routeS}=drive;spin(state);
assert.equal(calibration.ready,true);assert.equal(drive.x,x);assert.equal(drive.z,z);assert.ok(Math.abs(drive.heading-heading-Math.PI*2)<1e-9);assert.equal(drive.time,0);assert.equal(drive.progress,0);assert.equal(drive.routeS,routeS);assert.equal(drive.left,0);assert.equal(drive.right,0);assert.ok(drive.leftDistance>0&&drive.rightDistance<0);
for(const channel of calibration.channels){assert.ok(channel.count>=80);assert.ok(channel.max-channel.min>=ADC_MAX*.12);assert.equal(channel.threshold,(channel.min+channel.max)/2);}
});

test('visible hue is independent of IR; lamp intensity and IR spill change raw readings',()=>{
const lights=makeArenaLights(),initial=rawIR(.4,2,0,0,lights);lights.forEach(light=>light.color='#ff0000');assert.equal(rawIR(.4,2,0,0,lights),initial);
lights.forEach(light=>light.intensity=1.5);assert.ok(rawIR(.4,2,0,0,lights)>initial);lights.forEach(light=>light.ir=0);assert.ok(rawIR(.4,2,0,0,lights)<initial);
});

test('saturated sensors fail calibration and do not invent contrast',()=>{
const state=setup();state.lights.forEach(light=>{light.intensity=3;light.ir=1;});spin(state);assert.equal(state.calibration.ready,false);assert.equal(state.calibration.phase,'failed');assert.ok(state.calibration.channels.every(channel=>!channel.valid&&channel.min===ADC_MAX&&channel.max===ADC_MAX));
});

test('a uniform surface cannot pass a dark/light calibration',()=>{
const state=setup();state.drive.course={...standard,signal:()=>0};spin(state);assert.equal(state.calibration.ready,false);assert.ok(state.calibration.channels.every(channel=>!channel.valid));
});

test('lighting invalidates calibration; a fresh spin measures new thresholds',()=>{
const state=setup();spin(state);const old=state.calibration.channels.map(channel=>channel.threshold);state.lights.forEach(light=>light.ir=.65);state.calibration.invalidate();assert.equal(state.calibration.ready,false);assert.equal(state.calibration.phase,'stale');spin(state,1);assert.equal(state.calibration.ready,true);assert.equal(state.calibration.version,1);assert.ok(state.calibration.channels.every((channel,i)=>channel.threshold>old[i]));
});

for(const ir of [.35,.65])test(`calibrated readings steer a complete combined lap at ${ir*100}% ambient IR`,()=>{
const state=setup();state.lights.forEach(light=>light.ir=ir);spin(state);assert.equal(state.calibration.ready,true);
for(let i=0;i<30000&&!state.drive.lost&&state.drive.laps<1;i++)state.drive.step(.005);
assert.equal(state.drive.lost,false);assert.equal(state.drive.laps,1);
});

test('Dextron completes its planned route after calibration at the safe starting pose',()=>{
const state=setup('dextron');spin(state);for(let i=0;i<50000&&!state.drive.finished;i++)state.drive.step(.005);assert.equal(state.drive.finished,true);assert.equal(state.drive.progress,1);
});
