// Pointer rays are expressed in the sensor PCB's local coordinates. The test
// surface sits just beneath the downward-facing emitters, so top-side hovering
// cannot trigger a detection.
export function detectSensorBelow({origin,direction},radius=9){
if(origin.y>=-12||direction.y<=1e-6)return null;
const distance=(-12-origin.y)/direction.y;
const x=origin.x+direction.x*distance,z=origin.z+direction.z*distance;
const index=Math.round(x/23+2);
if(index<0||index>4||Math.hypot(x-(index-2)*23,z+131)>radius)return null;
return {index,x,z};
}
export function irOutputs(powered,index){
const active=powered&&Number.isInteger(index)&&index>=0&&index<5?index:-1;
return {powered:Boolean(powered),active,red:Array.from({length:5},(_,i)=>i===active)};
}
