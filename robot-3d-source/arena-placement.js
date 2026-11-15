import {ARENA} from './arena-physics.js';

export function insideArena(x,z){return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=ARENA.width/2&&Math.abs(z)<=ARENA.height/2;}

// Placement can be anywhere on the mat, including far from the course's spatial
// lookup bins. Project onto the main route only to initialize progress; never
// snap the actual car to the line or move it during calibration.
export function nearestRoute(course,x,z){
let best=null;
for(const segment of course.segments){
const t=Math.max(0,Math.min(1,((x-segment.a.x)*segment.dx+(z-segment.a.z)*segment.dz)/(segment.l*segment.l)));
const px=segment.a.x+t*segment.dx,pz=segment.a.z+t*segment.dz,distance=Math.hypot(x-px,z-pz);
if(!best||distance<best.distance)best={x:px,z:pz,s:segment.s+t*segment.l,distance,heading:Math.atan2(segment.dz,segment.dx)};
}
return best;
}

export function placeDrive(drive,calibration,x,z,heading=drive.heading){
if(!insideArena(x,z)||!Number.isFinite(heading))return false;
calibration.reset();calibration.reason='Car moved. Calibrate at this position before driving; every sensor must see line and background.';
Object.assign(drive,{x,z,heading,left:0,right:0,leftDistance:0,rightDistance:0,time:0,laps:0,travelled:0,finished:false,lost:false,filteredError:0,previousError:0,lastTurn:0,missing:0,state:'Ready'});
const frontX=x+Math.cos(heading)*ARENA.sensorAhead,frontZ=z+Math.sin(heading)*ARENA.sensorAhead,hit=nearestRoute(drive.course,frontX,frontZ);
drive.routeS=hit?.s??0;drive.progress=drive.routeS/drive.course.length;drive.lastProgress=drive.progress;drive.readSensors();return true;
}
