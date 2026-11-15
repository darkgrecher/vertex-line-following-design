import {ARENA,surfaceAt} from './arena-physics.js';

export const ADC_MAX=4095,SPIN_SPEED=1.4;
export const LIGHT_POSITIONS=[[-2.2,-1.5],[2.2,-1.5],[-2.2,1.5],[2.2,1.5]];
export function makeArenaLights(){return LIGHT_POSITIONS.map(([x,z],i)=>({id:i,x,z,color:'#ffffff',intensity:1,ir:.35}));}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// This is an illustrative analog IR model, not an RGB detector or a measured
// response curve for the user's board. Near-IR spill is independently adjustable.
export function rawIR(brightness,index,x,z,lights){
const gain=[.98,1.025,1,.965,1.015][index],offset=[.003,-.004,.001,.006,-.002][index];
let mean=0,local=0,normalizer=0;
for(const light of lights){const power=light.intensity*light.ir;mean+=power/lights.length;local+=power/(3.4**2+(x-light.x)**2+(z-light.z)**2);normalizer+=1/(3.4**2+light.x**2+light.z**2);}
const ambient=.55*(.92*mean+.08*local/normalizer);
return Math.round(ADC_MAX*clamp(.03+offset+gain*(.1+.58*brightness)+ambient,0,1));
}
export function prepareCalibrationPose(drive){
// Keep the full sweep on the mat. Dextron's photographed start is at the edge;
// park slightly farther along its first straight for the demonstration spin.
const margin=.34;
if(Math.abs(drive.x)>ARENA.width/2-margin||Math.abs(drive.z)>ARENA.height/2-margin){
const s=.65,p=drive.course.at(s);drive.x=p.x-Math.cos(p.heading)*ARENA.sensorAhead;drive.z=p.z-Math.sin(p.heading)*ARENA.sensorAhead;drive.heading=p.heading;drive.routeS=s;
}
drive.readSensors();
}
export class SpinCalibration{
constructor(){this.reset();}
reset(){this.phase='needed';this.angle=0;this.ready=false;this.reason='A full-circle calibration runs before driving.';this.version=-1;this.channels=Array.from({length:5},()=>({min:Infinity,max:-Infinity,count:0,threshold:null,valid:false}));}
begin(drive,version){this.reset();this.phase='spinning';this.version=version;this.startHeading=drive.heading;this.startX=drive.x;this.startZ=drive.z;this.reason='Sampling dark and light surfaces through 360°.';drive.readSensors();}
observe(i,raw,valid=true){if(this.phase!=='spinning'||!valid)return;const c=this.channels[i];c.min=Math.min(c.min,raw);c.max=Math.max(c.max,raw);c.count++;}
advance(drive,dt){
if(this.phase!=='spinning')return false;
const step=Math.min(dt,(Math.PI*2-this.angle)/SPIN_SPEED);this.angle=Math.min(Math.PI*2,this.angle+SPIN_SPEED*step);drive.x=this.startX;drive.z=this.startZ;drive.heading=this.startHeading+this.angle;
drive.left=SPIN_SPEED*ARENA.wheelTrack/2;drive.right=-drive.left;drive.leftDistance+=drive.left*step;drive.rightDistance+=drive.right*step;drive.state='Calibrating';drive.readSensors();
if(this.angle<Math.PI*2-1e-8)return false;
drive.heading=this.startHeading+Math.PI*2;drive.left=0;drive.right=0;
for(const c of this.channels){c.valid=c.count>=80&&c.max-c.min>=ADC_MAX*.12;c.threshold=c.valid?(c.min+c.max)/2:null;}
this.ready=this.channels.every(c=>c.valid);this.phase=this.ready?'ready':'failed';this.reason=this.ready?'Five thresholds ready for the current lighting.':'Insufficient contrast. Reduce ambient IR/intensity or recalibrate at the start.';drive.readSensors();return true;
}
invalidate(){this.ready=false;this.phase='stale';this.reason='Lighting changed. Recalibrate before continuing.';}
map(sample,index,lights,style){
const surface=surfaceAt(sample.x,sample.z,style),brightness=surface.whiteLine?sample.idealValue:1-sample.idealValue;
const raw=rawIR(brightness,index,sample.x,sample.z,lights),valid=Math.abs(sample.x)<ARENA.width/2&&Math.abs(sample.z)<ARENA.height/2;this.observe(index,raw,valid);
const c=this.channels[index],normal=this.ready?clamp((raw-c.min)/(c.max-c.min),0,1):raw/ADC_MAX,threshold=this.ready?c.threshold:ADC_MAX/2;
return {raw,brightness:normal,value:surface.whiteLine?normal:1-normal,detected:surface.whiteLine?raw>=threshold:raw<=threshold};
}
}
