export const ARENA={width:8,height:5.5,lineWidth:.025,dash:.16,gap:.065,wheelTrack:.178,wheelRadius:.024,sensorAhead:.225,sensorPitch:.023};
const SURFACES={
'black-solid':{key:'black-solid',id:1,whiteLine:false,dashed:false,label:'Black solid / white background'},
'black-dashed':{key:'black-dashed',id:2,whiteLine:false,dashed:true,label:'Black dashed / white background'},
'white-solid':{key:'white-solid',id:3,whiteLine:true,dashed:false,label:'White solid / black background'},
'white-dashed':{key:'white-dashed',id:4,whiteLine:true,dashed:true,label:'White dashed / black background'}
};
export const DEXTRON_WHITE_POLYGON=[[-4,-2.75],[-.25,-2.75],[-.2,1.31],[-2.19,1.31],[-2.18,-.1],[-4,-.1]];
function inPolygon(x,z,polygon){let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
export function dextronDashed(x,z){return x<-.9&&z>2.21&&z<2.43;}
export function dextronSurface(x,z){return inPolygon(x,z,DEXTRON_WHITE_POLYGON)?SURFACES['black-solid']:SURFACES[dextronDashed(x,z)?'white-dashed':'white-solid'];}
// One mat split into four connected surfaces. The same uninterrupted course
// crosses the section boundaries; a run never resets at a contrast change.
export const COMBINED_ZONES=[
{...SURFACES['white-dashed'],x0:-4,x1:0,z0:-2.75,z1:0},
{...SURFACES['white-solid'],x0:0,x1:4,z0:-2.75,z1:0},
{...SURFACES['black-solid'],x0:-4,x1:0,z0:0,z1:2.75},
{...SURFACES['black-dashed'],x0:0,x1:4,z0:0,z1:2.75}
];
export function surfaceAt(x,z,style='combined'){
if(style==='dextron')return dextronSurface(x,z);
if(typeof style==='boolean')return SURFACES[style?'black-dashed':'black-solid'];
return style==='combined'?COMBINED_ZONES[(z<0?0:2)+(x>=0?1:0)]:SURFACES[style]||SURFACES['black-solid'];
}
// A closed, competition-inspired course: long straight, double hairpins,
// linked S-bends and an outer return. Coordinates are metres on the mat.
const controls=[[-2.6,1.9],[-1.6,1.9],[-.6,1.9],[.4,1.9],[1.5,1.9],[2.55,1.9],[3.05,1.65],[3.15,1.1],[2.85,.65],[2.3,.6],[1.65,.6],[1.1,.95],[.55,1.1],[0,.9],[-.55,.5],[-1.15,.6],[-1.8,1.1],[-2.4,1.15],[-2.9,.8],[-3.05,.2],[-2.75,-.2],[-2.1,-.25],[-1.4,-.2],[-.8,-.45],[-.3,-.9],[.3,-1],[.85,-.65],[1.3,-.15],[1.85,0],[2.45,-.1],[3,-.5],[3.1,-1.15],[2.8,-1.7],[2.2,-1.95],[1.55,-1.95],[.9,-1.75],[.3,-1.65],[-.3,-1.9],[-.9,-2],[-1.55,-1.7],[-2.15,-1.45],[-2.8,-1.65],[-3.35,-1.4],[-3.45,-.7],[-3.45,.3],[-3.4,1.2],[-3.1,1.85]];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const wrap=(n,total)=>(n%total+total)%total;
function catmull(a,b,c,d,t){return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);}
export function createCourse(){
const points=[],n=controls.length;
for(let i=0;i<n;i++)for(let j=0;j<36;j++){
const p0=controls[wrap(i-1,n)],p1=controls[i],p2=controls[(i+1)%n],p3=controls[(i+2)%n],t=j/36;
points.push({x:catmull(p0[0],p1[0],p2[0],p3[0],t),z:catmull(p0[1],p1[1],p2[1],p3[1],t)});
}
return createPolylineCourse(points);
}
export function createPolylineCourse(points,{closed=true,lineWidth=ARENA.lineWidth,extras=[]}={}){
const segments=[],bins=new Map(),cell=.22;let length=0;
for(let i=0;i<points.length-(closed?0:1);i++){
const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),segment={a,b,dx,dz,l,s:length,index:i};segments.push(segment);length+=l;
for(let x=Math.floor(Math.min(a.x,b.x)/cell);x<=Math.floor(Math.max(a.x,b.x)/cell);x++)for(let z=Math.floor(Math.min(a.z,b.z)/cell);z<=Math.floor(Math.max(a.z,b.z)/cell);z++){const key=`${x},${z}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(segment);}
}
function nearest(x,z){
let best=null;const bx=Math.floor(x/cell),bz=Math.floor(z/cell),seen=new Set();
for(let ix=bx-1;ix<=bx+1;ix++)for(let iz=bz-1;iz<=bz+1;iz++)for(const seg of bins.get(`${ix},${iz}`)||[]){if(seen.has(seg.index))continue;seen.add(seg.index);const t=clamp(((x-seg.a.x)*seg.dx+(z-seg.a.z)*seg.dz)/(seg.l*seg.l),0,1),px=seg.a.x+t*seg.dx,pz=seg.a.z+t*seg.dz,d=Math.hypot(x-px,z-pz);if(!best||d<best.distance)best={distance:d,s:seg.s+t*seg.l,index:seg.index,x:px,z:pz,heading:Math.atan2(seg.dz,seg.dx)};}
return best;
}
function at(distance){const s=closed?wrap(distance,length):clamp(distance,0,length);let lo=0,hi=segments.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(segments[mid].s<=s)lo=mid;else hi=mid-1;}const seg=segments[lo],t=(s-seg.s)/seg.l;return {x:seg.a.x+t*seg.dx,z:seg.a.z+t*seg.dz,heading:Math.atan2(seg.dz,seg.dx)};}
const extraCourses=extras.map(extra=>createPolylineCourse(extra,{closed:false,lineWidth}));
function signal(x,z,style){let hit=nearest(x,z);for(const extra of extraCourses){const candidate=extra.nearest(x,z);if(candidate&&(!hit||candidate.distance<hit.distance))hit=candidate;}if(!hit)return 0;const surface=surfaceAt(hit.x,hit.z,style);if(surface.dashed&&wrap(hit.s,ARENA.dash+ARENA.gap)>ARENA.dash)return 0;return clamp((lineWidth/2+.006-hit.distance)/.01,0,1);}
return {points,segments,length,nearest,at,signal,closed,lineWidth,extras};
}
export class ArenaDrive{
constructor(course){this.course=course;this.cruise=.35;this.dashed=false;this.surfaceStyle=null;this.reset();}
reset(){const start=this.course.at(0);this.x=start.x-Math.cos(start.heading)*ARENA.sensorAhead;this.z=start.z-Math.sin(start.heading)*ARENA.sensorAhead;this.heading=start.heading;this.left=0;this.right=0;this.leftDistance=0;this.rightDistance=0;this.time=0;this.laps=0;this.progress=0;this.travelled=0;this.lastProgress=0;this.routeS=0;this.finished=false;this.filteredError=0;this.previousError=0;this.lastTurn=0;this.missing=0;this.lost=false;this.state='Ready';this.sensors=[];this.readSensors();}
readSensors(){const c=Math.cos(this.heading),s=Math.sin(this.heading);this.sensors=Array.from({length:5},(_,i)=>{const lateral=(2-i)*ARENA.sensorPitch,x=this.x+c*ARENA.sensorAhead+s*lateral,z=this.z+s*ARENA.sensorAhead-c*lateral,idealValue=this.course.signal(x,z,this.surfaceStyle??this.dashed),sample={x,z,value:idealValue,idealValue};return this.signalMapper?{...sample,...this.signalMapper(sample,i)}:sample;});return this.sensors;}
step(dt){
if(this.lost||this.finished)return;
if(this.course.routeAssisted){this.stepRoute(dt);return;}
this.readSensors();const strength=this.sensors.reduce((a,s)=>a+s.value,0);let turn;
if(strength>.12){const error=this.sensors.reduce((a,s,i)=>a+(i-2)*s.value,0)/strength;this.filteredError+=(error-this.filteredError)*Math.min(1,dt/.035);const derivative=(this.filteredError-this.previousError)/dt;turn=1.65*this.filteredError+.035*derivative;this.previousError=this.filteredError;this.lastTurn=turn;this.missing=0;this.state='Following';}
else {this.missing+=dt;turn=this.lastTurn*Math.exp(-Math.max(0,this.missing-.15)*2);this.state=this.missing<.65?'Gap memory':'Searching';}
if(this.missing>1.5||Math.abs(this.x)>ARENA.width/2-.05||Math.abs(this.z)>ARENA.height/2-.05){this.lost=true;this.left=0;this.right=0;this.state='Line lost';return;}
turn=clamp(turn,-3.5,3.5);const speed=this.cruise/(1+.28*Math.abs(turn));this.left=clamp(speed+turn*ARENA.wheelTrack/2,-.55,.85);this.right=clamp(speed-turn*ARENA.wheelTrack/2,-.55,.85);
const v=(this.left+this.right)/2,omega=(this.left-this.right)/ARENA.wheelTrack,mid=this.heading+omega*dt/2;this.x+=Math.cos(mid)*v*dt;this.z+=Math.sin(mid)*v*dt;this.heading+=omega*dt;this.leftDistance+=this.left*dt;this.rightDistance+=this.right*dt;this.time+=dt;
const front=this.sensors[2],hit=this.course.nearest(front.x,front.z);if(hit&&hit.distance<.15){const fraction=hit.s/this.course.length,delta=fraction-this.lastProgress;if(delta<-.8&&this.travelled>this.course.length*.65){this.laps++;this.travelled=0;}const step=delta<-.8?1+delta:delta>.8?delta-1:delta;if(step>0&&step<.03)this.travelled+=step*this.course.length;this.progress=fraction;this.lastProgress=fraction;}
this.readSensors();
}
stepRoute(dt){
this.readSensors();const front=this.sensors[2];let closest=Infinity,best=this.routeS;
for(let s=Math.max(0,this.routeS-.05);s<=Math.min(this.course.length,this.routeS+.5);s+=.012){const p=this.course.at(s),distance=Math.hypot(front.x-p.x,front.z-p.z);if(distance<closest){closest=distance;best=s;}}
this.routeS=Math.max(this.routeS,best);this.progress=this.routeS/this.course.length;
if(this.course.length-this.routeS<.065){this.finished=true;this.progress=1;this.laps=1;this.left=0;this.right=0;this.state='Finished';return;}
const target=this.course.at(this.routeS+.12);let error=Math.atan2(target.z-this.z,target.x-this.x)-this.heading;error=Math.atan2(Math.sin(error),Math.cos(error));
const turn=clamp(error*4,-3.2,3.2),speed=this.cruise/(1+2*Math.abs(error));this.left=clamp(speed+turn*ARENA.wheelTrack/2,-.55,.85);this.right=clamp(speed-turn*ARENA.wheelTrack/2,-.55,.85);
const v=(this.left+this.right)/2,omega=(this.left-this.right)/ARENA.wheelTrack,mid=this.heading+omega*dt/2;this.x+=Math.cos(mid)*v*dt;this.z+=Math.sin(mid)*v*dt;this.heading+=omega*dt;this.leftDistance+=this.left*dt;this.rightDistance+=this.right*dt;this.time+=dt;this.state=this.sensors.reduce((sum,s)=>sum+s.value,0)>.12&&Math.abs(error)<.3?'Following route':'Planned turn';this.readSensors();
}
}
