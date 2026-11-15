import {ARENA,DEXTRON_WHITE_POLYGON,createPolylineCourse} from './arena-physics.js';

function denseLine(points,a,b){const count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.012));for(let i=1;i<=count;i++)points.push({x:a[0]+(b[0]-a[0])*i/count,z:a[1]+(b[1]-a[1])*i/count});}
function path(start){const points=[{x:start[0],z:start[1]}];return {points,line(x,z){const last=points.at(-1);denseLine(points,[last.x,last.z],[x,z]);return this;},curve(x1,z1,x2,z2,x,z){const a=points.at(-1),count=Math.max(30,Math.ceil((Math.hypot(x1-a.x,z1-a.z)+Math.hypot(x2-x1,z2-z1)+Math.hypot(x-x2,z-z2))/.012));for(let i=1;i<=count;i++){const t=i/count,u=1-t;points.push({x:u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*x,z:u*u*u*a.z+3*u*u*t*z1+3*u*t*t*z2+t*t*t*z});}return this;}};}
function line(points){const p=path(points[0]);for(const [x,z]of points.slice(1))p.line(x,z);return p.points;}

// Native vector reconstruction of the supplied oblique photograph. Scale is
// illustrative. Extra branches and cross markers remain painted on the mat;
// the open demonstration route chooses a defined path at the junctions.
export function createDextronCourse(){
const route=path([-3.6,-2.48]).line(-3.6,-.58).line(-2.32,-.58).line(-2.32,-.82);
const cx=-2.32,cz=-1.47,r=.65,start=Math.PI/2,end=Math.PI*2+Math.PI*7/4;
for(let i=1;i<=500;i++){const angle=start+(end-start)*i/500;route.line(cx+r*Math.cos(angle),cz+r*Math.sin(angle));}
route.line(-1.63,-2.36).line(-.74,-2.36).line(-.74,-.11).line(-1.4,-.11).line(-1.43,.85).line(-3.78,.85).line(-3.78,2.32).line(-.05,2.32)
.curve(.22,2.32,.33,2.2,.33,1.98).line(.27,-.6).line(1.93,-.6).line(1.87,-1.44).line(.23,-1.46).line(.23,-1.89)
.curve(.23,-2.4,.85,-2.42,1.45,-2.4).curve(2.5,-2.42,2.8,-2.2,2.96,-1.47).line(2.45,-1.05).line(3.02,-.55).line(2.6,-.14)
.curve(2.65,.3,2.92,.65,3.05,1.15).curve(3.35,2.03,2.47,2.02,1.94,1.69).curve(1.48,1.4,1.35,.96,1.52,.66)
.curve(1.63,.45,2.05,.21,1.87,.05).curve(1.65,-.28,.84,-.12,.85,.3).line(.88,1.62)
.curve(.9,2.13,1.34,2.3,1.94,2.3).line(3.15,2.3).curve(3.5,2.3,3.65,2.1,3.65,1.82).line(3.65,-2.48);
const extras=[
line([[-.74,-.11],[-.74,1.6],[-2.1,1.6]]),line([[-1.4,-.65],[-1.4,-.11]]),line([[-2.65,.1],[-2.65,1.6]]),
line([[-3.94,-2.25],[-3.27,-2.25]]),line([[3.37,-1.2],[3.93,-1.2]])
];
const course=createPolylineCourse(route.points,{closed:false,lineWidth:.04,extras});course.routeAssisted=true;course.name='Dextron arena';return course;
}

export function paintDextronMat(ctx,w,h,course){
ctx.fillStyle='#080a0c';ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.scale(w/ARENA.width,h/ARENA.height);
const polygon=()=>{ctx.moveTo(...DEXTRON_WHITE_POLYGON[0]);for(const p of DEXTRON_WHITE_POLYGON.slice(1))ctx.lineTo(...p);ctx.closePath();};
const allPaths=()=>{ctx.beginPath();for(const points of [course.points,...course.extras]){ctx.moveTo(points[0].x,points[0].z);for(const p of points.slice(1))ctx.lineTo(p.x,p.z);}ctx.stroke();};
ctx.beginPath();polygon();ctx.fillStyle='#ffffff';ctx.fill();ctx.lineWidth=course.lineWidth;ctx.lineJoin='round';ctx.lineCap='round';
// White tape on the black area, with the photographed bottom-left dash zone.
ctx.save();ctx.beginPath();ctx.rect(-4,-2.75,8,5.5);polygon();ctx.clip('evenodd');
ctx.save();ctx.beginPath();ctx.rect(-4,-2.75,8,5.5);ctx.rect(-4,2.21,3.1,.22);ctx.clip('evenodd');ctx.strokeStyle='#ffffff';allPaths();ctx.restore();
ctx.save();ctx.beginPath();ctx.rect(-4,2.21,3.1,.22);ctx.clip();ctx.strokeStyle='#ffffff';ctx.lineCap='butt';ctx.setLineDash([ARENA.dash,ARENA.gap]);allPaths();ctx.restore();ctx.restore();
ctx.save();ctx.beginPath();polygon();ctx.clip();ctx.strokeStyle='#080a0c';ctx.setLineDash([]);allPaths();ctx.restore();
ctx.fillStyle='#ffffff';for(const [x,z]of [[.05,-2.73],[.65,2.71],[-3.96,-.06]])ctx.fillRect(x-.07,z-.035,.14,.07);
ctx.restore();ctx.strokeStyle='#5a6b67';ctx.lineWidth=2;ctx.strokeRect(20,20,w-40,h-40);ctx.fillStyle='#8ca89a';ctx.font='600 20px sans-serif';ctx.fillText('DEXTRON ARENA / PHOTO-BASED LAYOUT',48,h-36);
}
