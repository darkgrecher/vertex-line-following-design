import test from 'node:test';
import assert from 'node:assert/strict';
import {ARENA,surfaceAt,createCourse,ArenaDrive} from './arena-physics.js';
import {createDextronCourse} from './dextron.js';

const course=createCourse();
test('course is closed, finite and stays on the mat',()=>{
assert.ok(course.length>30);
const a=course.at(0),b=course.at(course.length);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);
for(const p of course.points){assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.z));assert.ok(Math.abs(p.x)<ARENA.width/2-.2&&Math.abs(p.z)<ARENA.height/2-.2);}
});
test('combined arena has all four styles in four adjoining sections',()=>{
assert.equal(surfaceAt(-1,1).key,'black-solid');assert.equal(surfaceAt(1,1).key,'black-dashed');assert.equal(surfaceAt(1,-1).key,'white-solid');assert.equal(surfaceAt(-1,-1).key,'white-dashed');
});
for(const speed of [.35,.65])test(`combined arena: uninterrupted lap through every surface at ${speed} m/s`,()=>{
const car=new ArenaDrive(course);car.cruise=speed;car.surfaceStyle='combined';const visited=new Set();let gaps=0;
for(let i=0;i<30000&&!car.lost&&car.laps<1;i++){car.step(.005);const front=car.sensors[2];visited.add(surfaceAt(front.x,front.z).key);if(car.state==='Gap memory')gaps++;}
assert.equal(car.lost,false);assert.equal(car.laps,1);assert.equal(visited.size,4);assert.ok(gaps>100);
});
test('initial car pose puts the centre sensor on the line',()=>{
const car=new ArenaDrive(course);assert.ok(car.sensors[2].value>.8);assert.equal(car.sensors[0].value,0);assert.equal(car.sensors[4].value,0);
});
for(const speed of [.35,.65])for(const dashed of [false,true])test(`${dashed?'dashed':'solid'} course: full sensor-driven lap at ${speed} m/s`,()=>{
const car=new ArenaDrive(course);car.cruise=speed;car.dashed=dashed;let gapFrames=0,differentialFrames=0;
for(let i=0;i<30000&&!car.lost&&car.laps<1;i++){car.step(.005);if(car.state==='Gap memory')gapFrames++;if(Math.abs(car.left-car.right)>.03)differentialFrames++;assert.ok(Number.isFinite(car.x)&&Number.isFinite(car.z)&&Number.isFinite(car.heading));}
assert.equal(car.lost,false);assert.equal(car.laps,1);assert.ok(differentialFrames>500);assert.ok(car.leftDistance>25&&car.rightDistance>25);if(dashed)assert.ok(gapFrames>100);
});
test('Dextron layout is an open photo-based route with both contrasts and a dash zone',()=>{
const c=createDextronCourse();assert.equal(c.closed,false);assert.equal(c.lineWidth,.04);assert.ok(c.extras.length>=5);assert.ok(c.length>45);for(const p of c.points)assert.ok(Math.abs(p.x)<4&&Math.abs(p.z)<2.75);
assert.equal(surfaceAt(-3,-1,'dextron').whiteLine,false);assert.equal(surfaceAt(-3,1,'dextron').whiteLine,true);assert.equal(surfaceAt(-2,2.32,'dextron').dashed,true);assert.ok(c.signal(-2.65,1.4,'dextron')>.8);
});
for(const speed of [.35,.65])test(`Dextron planned route reaches the finish at ${speed} m/s`,()=>{
const c=createDextronCourse(),car=new ArenaDrive(c);car.cruise=speed;car.surfaceStyle='dextron';let previous=0;
for(let i=0;i<50000&&!car.finished;i++){car.step(.005);assert.ok(car.routeS>=previous);previous=car.routeS;assert.ok(Number.isFinite(car.x)&&Number.isFinite(car.z));assert.ok(Math.abs(car.x)<4&&Math.abs(car.z)<2.75);}
assert.equal(car.finished,true);assert.equal(car.progress,1);assert.equal(car.laps,1);assert.equal(car.left,0);assert.equal(car.right,0);
});
