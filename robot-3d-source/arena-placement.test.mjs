import test from 'node:test';
import assert from 'node:assert/strict';
import {ARENA,ArenaDrive,createCourse} from './arena-physics.js';
import {createDextronCourse} from './dextron.js';
import {SpinCalibration,makeArenaLights} from './arena-calibration.js';
import {insideArena,nearestRoute,placeDrive} from './arena-placement.js';

function setup(dextron=false){const drive=new ArenaDrive(dextron?createDextronCourse():createCourse()),calibration=new SpinCalibration(),lights=makeArenaLights();drive.surfaceStyle=dextron?'dextron':'black-solid';drive.signalMapper=(sample,i)=>calibration.map(sample,i,lights,drive.surfaceStyle);return {drive,calibration};}
function spin({drive,calibration}){calibration.begin(drive,0);while(calibration.phase==='spinning')calibration.advance(drive,1/60);}

test('placement accepts exact mat boundaries and rejects outside or non-finite coordinates',()=>{
assert.equal(insideArena(4,2.75),true);assert.equal(insideArena(-4,-2.75),true);
const {drive,calibration}=setup(),before={x:drive.x,z:drive.z,heading:drive.heading};calibration.ready=true;
for(const [x,z,h] of [[4.01,0,0],[0,-2.76,0],[NaN,0,0],[0,Infinity,0],[0,0,NaN]]){assert.equal(placeDrive(drive,calibration,x,z,h),false);assert.deepEqual({x:drive.x,z:drive.z,heading:drive.heading},before);assert.equal(calibration.ready,true);}
});

test('moving clears old calibration, motion, failures and run history while preserving settings',()=>{
const {drive,calibration}=setup();Object.assign(drive,{lost:true,finished:true,time:12,laps:2,left:.3,right:.2,missing:2,filteredError:.6,travelled:16});calibration.ready=true;drive.cruise=.55;
assert.equal(placeDrive(drive,calibration,1.13,-.71,1.2),true);assert.equal(drive.x,1.13);assert.equal(drive.z,-.71);assert.equal(drive.heading,1.2);assert.equal(calibration.ready,false);assert.equal(calibration.phase,'needed');
for(const key of ['time','laps','left','right','missing','filteredError','travelled','leftDistance','rightDistance'])assert.equal(drive[key],0);
assert.equal(drive.lost,false);assert.equal(drive.finished,false);assert.equal(drive.cruise,.55);assert.equal(drive.sensors.length,5);assert.equal(drive.lastProgress,drive.progress);
});

test('a new on-line position calibrates in place and can continue tracking',()=>{
const state=setup(),{drive,calibration}=state,p=drive.course.at(4);
placeDrive(drive,calibration,p.x-Math.cos(p.heading)*ARENA.sensorAhead,p.z-Math.sin(p.heading)*ARENA.sensorAhead,p.heading);const {x,z,heading}=drive;spin(state);
assert.equal(calibration.ready,true);assert.equal(drive.x,x);assert.equal(drive.z,z);assert.ok(Math.abs(drive.heading-heading-Math.PI*2)<1e-9);assert.equal(drive.time,0);
for(let i=0;i<2000&&!drive.lost;i++)drive.step(.005);assert.equal(drive.lost,false);assert.ok(Math.hypot(drive.x-x,drive.z-z)>.5);
});

test('placement on a blank region stays exact and fails calibration instead of snapping to a line',()=>{
const state=setup(),{drive,calibration}=state;placeDrive(drive,calibration,0,2.6,0);spin(state);assert.equal(drive.x,0);assert.equal(drive.z,2.6);assert.equal(calibration.ready,false);
});

test('Dextron placement initializes the nearby route segment rather than returning to the original start',()=>{
const {drive,calibration}=setup(true),s=drive.course.length*.8,p=drive.course.at(s);
placeDrive(drive,calibration,p.x-Math.cos(p.heading)*ARENA.sensorAhead,p.z-Math.sin(p.heading)*ARENA.sensorAhead,p.heading);assert.ok(Math.abs(drive.routeS-s)<.01);
const {x,z}=drive;drive.step(.005);assert.ok(drive.routeS>=s-.01);assert.ok(Math.hypot(drive.x-x,drive.z-z)<.01);
assert.ok(nearestRoute(drive.course,0,0));
});
