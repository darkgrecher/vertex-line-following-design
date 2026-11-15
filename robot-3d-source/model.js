import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {esp32Left,esp32Right,oledPins,pinDiagram} from './pinouts.js';
import esp32ReferenceImage from './assets/esp32-pinout.png';
import {connections,driverControlPins,driverOutputPins,wiringGuide} from './wiring.js';
import {detectSensorBelow,irOutputs} from './simulation.js';
import {createArena} from './arena.js';

try { init(); } catch (error) { console.error(error); document.querySelector('#loading').classList.add('hidden'); document.querySelector('#error').classList.remove('hidden'); }

function init(){
const host=document.querySelector('#viewport');
let arena=null;
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
host.appendChild(renderer.domElement);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(38,1,1,2500);
camera.position.set(265,285,340);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,8,-8);controls.enableDamping=true;controls.dampingFactor=.075;controls.minDistance=105;controls.maxDistance=1800;controls.autoRotateSpeed=.7;controls.minPolarAngle=.04;controls.maxPolarAngle=Math.PI-.04;
controls.zoomToCursor=true;
scene.add(new THREE.HemisphereLight(0xd3f5ec,0x718383,1.5));
const key=new THREE.DirectionalLight(0xffefdb,3);key.position.set(100,250,120);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-230,right:230,top:230,bottom:-230,near:1,far:650});key.shadow.bias=-.001;key.shadow.normalBias=.08;scene.add(key);
const fill=new THREE.DirectionalLight(0x79c8dc,1);fill.position.set(-180,70,-150);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffffff,1);rim.position.set(40,20,-220);scene.add(rim);
const undersideLight=new THREE.DirectionalLight(0xdceee8,2.8);undersideLight.position.set(40,-180,-35);scene.add(undersideLight);
const car=new THREE.Group();scene.add(car);
const chassis=new THREE.Group(),deck=new THREE.Group(),front=new THREE.Group(),batteryLayer=new THREE.Group();car.add(chassis,deck,front,batteryLayer);
const m=(color,roughness=.6,metalness=.1)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const mat={brown:m('#784124'),edge:m('#b07e42'),green:m('#204d35'),black:m('#182025'),rubber:m('#20282b',.92,0),white:m('#d9d7c5',.65),silver:m('#b9c4c5',.28,.8),gold:m('#c3a065',.35,.7),red:m('#b83735'),blue:m('#174f94'),chip:m('#151b20'),wire:m('#b8423e'),yellow:m('#d6b85a')};
const info=[
{id:1,title:'Five IR sensors',location:'Front crossbar · underneath',detail:'S0 left → GPIO25; S1 → GPIO26; S2 centre → GPIO27; S3 → GPIO14; S4 right → GPIO12. The array uses 5 V. In the light simulation, a green LED shows power and each sensor has its own red indicator. Choose Test IR sensors and hover beneath a sensor to trigger it. Signal routes need a 3.3 V output-level check or a suitable interface before direct ESP32 connection.'},
{id:2,title:'Front ball caster',location:'Under the long front arm',detail:'The single steel ball caster supports the front of your car. Its position follows your photographs, between the sensor crossbar and the electronics.'},
{id:3,title:'Ruler & perfboard chassis',location:'One rectangular lower perfboard',detail:'The rectangular lower board carries the battery and JST connector. Its underside attaches to the ruler. The two front brass spacers stand directly on the exposed ruler, while the rear spacers stand on the lower board, matching your latest photos.'},
{id:4,title:'ESP-WROOM-32 · 38 pins',location:'Main deck · two 19-pin headers',detail:'Pin names and order match the 38-pin ESP-WROOM-32 development-board diagram you supplied. The two socket strips stay on the chassis when the controller detaches. Open Pin labels to read the board labels and GPIO aliases.'},
{id:5,title:'TB6612 motor driver',location:'Main deck · rear centre-left',detail:'Motor A: PWMA=GPIO2, AIN1=GPIO4, AIN2=GPIO16. Motor B: PWMB=GPIO19, BIN1=GPIO18, BIN2=GPIO5. STBY=GPIO17. Logic VCC uses ESP32 3V3; VM comes from the switch. Its 3.7–4.2 V raw supply is below the specified 4.5 V minimum for PWM operation. Open Connections for its supply limitations.'},
{id:6,title:'Power switch',location:'Main deck · rear-left',detail:'The two-terminal on/off switch interrupts battery positive. Its input receives battery +; its output feeds the car power supply. Battery negative remains on the shared ground. Click the rocker or use Car power to toggle the OLED and IR LEDs in the viewer.'},
{id:7,title:'Left calibration button',location:'Main deck · GPIO32 / CAL1',detail:'Reserved for future calibration. GPIO32 connects to one button contact and a 10 kΩ pull-up to ESP32 3V3; the opposite contact connects to GND. Released = HIGH, pressed = LOW. The pull-up resistor detaches with this button. Use INPUT mode and software debouncing; no calibration action is programmed yet.'},
{id:8,title:'Battery pack · 2 in parallel',location:'Between the rear board layers',detail:'You confirmed two 3.7 V phone batteries connected in parallel: 3.7 V nominal and 4.2 V fully charged. Positive connects through the on/off switch; negative connects to shared ground. The 7805 cannot produce 5 V from this pack.'},
{id:9,title:'Left gearmotor',location:'Under the lower board · left',detail:'Mounted fully beneath the lower perfboard. The gearmotor and shaft detach independently from its wheel and the chassis mounting plate.'},
{id:10,title:'7805 regulator · 3 pins',location:'Between driver and buttons',detail:'IN receives switched battery positive; GND joins battery negative. A 7805 steps voltage down and cannot produce 5 V from your 3.7–4.2 V pack. Its output-to-IR route does not meet the array’s 5 V requirement. Open Connections for the supply limitations.'},
{id:11,title:'0.96-inch I2C OLED',location:'Free space beside the ESP32',detail:'Confirmed header order: GND, VCC, SCL, SDA. Illustrated connections: GND → ESP32 GND, VCC → 3V3, SCL → GPIO22, SDA → GPIO21. The I2C GPIO choices follow your supplied ESP32 pinout.'},
{id:12,title:'JST-style connector',location:'Upright at the lower board front edge',detail:'The white upright plug mates with a socket attached to the rectangular lower perfboard. Wires emerge upward, following your close-up photos. The exact connector series and pin count remain approximate; wiring is illustrative.'},
{id:13,title:'Right gearmotor',location:'Under the lower board · right',detail:'The right gearmotor is separate from the left motor and both wheels. Its mounting plate and screws remain attached to the chassis.'},
{id:14,title:'Left wheel',location:'Left motor shaft',detail:'The rubber tyre and hub separate as one wheel assembly, sliding outward from the left motor shaft.'},
{id:15,title:'Right wheel',location:'Right motor shaft',detail:'The right wheel separates independently from the right gearmotor and the chassis.'},
{id:16,title:'Right calibration button',location:'Main deck · GPIO33 / CAL2',detail:'Reserved for future calibration. GPIO33 connects to one button contact and a separate 10 kΩ pull-up to ESP32 3V3; the opposite contact connects to GND. Released = HIGH, pressed = LOW. The pull-up resistor detaches with this button. Use INPUT mode and software debouncing; no calibration action is programmed yet.'}
];
document.querySelector('#partCount').textContent=`${info.length} parts`;
const parts=new Map();
const terminals=new Map();
function terminal(name,partId,coords){terminals.set(name,{partId,point:new THREE.Vector3(...coords)});}
function part(id,parent){const g=new THREE.Group();g.userData.partId=id;parent.add(g);parts.set(id,g);return g;}
function box(parent,w,h,d,x,y,z,material){const a=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);a.position.set(x,y,z);a.castShadow=true;a.receiveShadow=true;parent.add(a);return a;}
function cylinder(parent,r,h,x,y,z,material,segments=24,axis='y'){const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,segments),material);if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function sphere(parent,r,x,y,z,material){const o=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),material);o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o;}
function texture(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
function plane(parent,w,d,x,y,z,map,under=false){const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshStandardMaterial({map,roughness:.68,metalness:.12,side:THREE.DoubleSide}));mesh.rotation.x=under?Math.PI/2:-Math.PI/2;mesh.position.set(x,y,z);parent.add(mesh);return mesh;}
function label(parent,text,w,d,x,y,z,bg='#bfbfac',fg='#293237',fontSize=53){const t=texture(512,128,(c,W,H)=>{c.fillStyle=bg;c.fillRect(0,0,W,H);c.fillStyle=fg;c.font=`600 ${fontSize}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(text,W/2,H/2);});return plane(parent,w,d,x,y,z,t);}
function pinRow(parent,names,w,d,x,y,z,bg='#182025'){
const map=texture(names.length>4?4096:1024,256,(c,W,H)=>{c.fillStyle=bg;c.fillRect(0,0,W,H);c.font=`600 ${names.length>4?86:130}px monospace`;c.textAlign='center';c.textBaseline='middle';names.forEach((name,i)=>{c.fillStyle=['GND'].includes(name)?'#acd9ef':['3V3','5V','VCC'].includes(name)?'#ffd08c':'#e0ede3';c.fillText(name,(i+.5)*W/names.length,H/2);});});
return plane(parent,w,d,x,y,z,map);
}
function perfTexture(w,d,green=false){return texture(Math.max(256,Math.round(w*7)),Math.max(128,Math.round(d*7)),(c,W,H)=>{
c.fillStyle=green?'#23583e':'#8b4d2c';c.fillRect(0,0,W,H);const step=2.54*W/w;
for(let x=step/2;x<W;x+=step)for(let y=step/2;y<H;y+=step){c.beginPath();c.arc(x,y,step*.30,0,Math.PI*2);c.fillStyle=green?'#b4b69a':'#bd945d';c.fill();c.beginPath();c.arc(x,y,step*.135,0,Math.PI*2);c.fillStyle='#24282a';c.fill();}
c.strokeStyle=green?'#c4d0b04a':'#ead8a855';c.lineWidth=1.3;for(let x=step/2;x<W;x+=step*5){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();}for(let y=step/2;y<H;y+=step*5){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}
});}
function perf(parent,w,d,x,y,z){const side=mat.edge;const top=new THREE.MeshStandardMaterial({map:perfTexture(w,d),roughness:.75});const bottom=new THREE.MeshStandardMaterial({map:perfTexture(w,d,true),roughness:.72});return box(parent,w,1.6,d,x,y,z,[side,side,top,bottom,side,side]);}
function screw(parent,x,y,z){cylinder(parent,1.7,.7,x,y,z,mat.silver,16);box(parent,2.1,.14,.35,x,y+.38,z,mat.black);}
function post(parent,x,y,z,h){cylinder(parent,1.6,h,x,y,z,mat.gold,6);screw(parent,x,y+h/2+.4,z);}
function chip(parent,w,d,x,y,z){box(parent,w,1.5,d,x,y,z,mat.chip);for(let i=-w/2+.9;i<w/2;i+=1.6){box(parent,.55,.35,1.8,x+i,y-.3,z-d/2-.5,mat.silver);box(parent,.55,.35,1.8,x+i,y-.3,z+d/2+.5,mat.silver);}}
function cable(parent,coords,color,r=.62){const curve=new THREE.CatmullRomCurve3(coords.map(p=>new THREE.Vector3(...p)));const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,32,r,6,false),m(color,.7,0));parent.add(mesh);mesh.castShadow=true;return mesh;}
// Rear platform, central ruler and raised electronics deck retain the photographed T shape.
const lowerBoardY=1.2,lowerBoardThickness=1.6;
const lowerBoardTop=lowerBoardY+lowerBoardThickness/2,lowerBoardBottom=lowerBoardY-lowerBoardThickness/2;
const rulerThickness=1.2,rulerTop=lowerBoardBottom,rulerBottom=rulerTop-rulerThickness,rulerY=(rulerTop+rulerBottom)/2;
const frame=part(3,chassis);
// A single rectangular lower board, as shown in the latest close-up photos.
// Its front edge supports the JST; there is no separate central board section.
perf(frame,154,82,0,lowerBoardY,74.5);
box(frame,27,rulerThickness,223,0,rulerY,-11,mat.silver);
const rulerTexture=texture(256,2048,(c,W,H)=>{c.fillStyle='#aab6b4';c.fillRect(0,0,W,H);const gr=c.createLinearGradient(0,0,W,0);gr.addColorStop(0,'#ffffff44');gr.addColorStop(.5,'#53606133');gr.addColorStop(1,'#ffffff44');c.fillStyle=gr;c.fillRect(0,0,W,H);c.fillStyle='#263238';c.strokeStyle='#263238';c.lineWidth=2;for(let i=0;i<220;i++){let y=i*H/223;c.beginPath();c.moveTo(0,y);c.lineTo(i%10===0?61:i%5===0?43:25,y);c.moveTo(W,y);c.lineTo(W-(i%10===0?50:24),y);c.stroke();if(i%10===0){c.font='26px sans-serif';c.fillText(String(i/10),70,y+9);}}});
plane(frame,26.7,222,0,rulerTop+.03,-11,rulerTexture);
plane(frame,26.7,222,0,rulerBottom-.03,-11,rulerTexture,true);
const upperFrame=part(30,deck);upperFrame.userData.partId=3;parts.delete(30);perf(upperFrame,106,105,0,28,52);
// The front spacers stand directly on the exposed metal ruler, forward of
// the lower board. Keep their feet seated on the ruler, not in open space.
for(const x of [-8,8]){
const z=12;
cylinder(frame,2.6,.7,x,rulerTop+.35,z,mat.silver,20);
cylinder(frame,1.6,13.05,x,7.625,z,mat.gold,6);
cylinder(frame,1.6,13.05,x,20.675,z,mat.gold,6);
cylinder(frame,2.6,.7,x,rulerBottom-.35,z,mat.silver,20);
cylinder(frame,2,1.8,x,rulerBottom-1.6,z,mat.gold,6);
cylinder(frame,.85,5.3,x,-.65,z,mat.silver,12);
cylinder(upperFrame,2.6,.7,x,29.15,z,mat.silver,20);
screw(upperFrame,x,29.85,z);
}
// The rear of the ruler is clamped to the motor platform from below as well.
for(const z of [72,96]){
cylinder(frame,2.6,.7,0,lowerBoardTop+.35,z,mat.silver,20);
screw(frame,0,lowerBoardTop+1.05,z);
cylinder(frame,.85,5.3,0,-.65,z,mat.silver,12);
cylinder(frame,2.6,.7,0,rulerBottom-.35,z,mat.silver,20);
cylinder(frame,2,1.8,0,rulerBottom-1.6,z,mat.gold,6);
}
// Rear supports seat on the lower perfboard, outside the battery footprint.
// Two joined hexagonal sections reproduce the stacked brass spacers in the photo.
for(const x of [-46,46]){
const z=99;
cylinder(frame,2.6,.7,x,2.35,z,mat.silver,20);
cylinder(frame,1.8,12.25,x,8.825,z,mat.gold,6);
cylinder(frame,1.8,12.25,x,21.075,z,mat.gold,6);
cylinder(frame,1.83,.3,x,14.95,z,mat.gold,6);
cylinder(frame,2,1.8,x,-.5,z,mat.gold,6);
cylinder(frame,.85,2.8,x,-1.2,z,mat.silver,12);
cylinder(upperFrame,2.6,.7,x,29.15,z,mat.silver,20);
screw(upperFrame,x,29.85,z);
}
const frontFrame=new THREE.Group();frontFrame.userData.partId=3;front.add(frontFrame);perf(frontFrame,146,27,0,lowerBoardY,-127);for(const x of [-54,54])screw(frontFrame,x,lowerBoardTop+.5,-127);
screw(frontFrame,0,lowerBoardTop+.5,-119);
cylinder(frontFrame,.85,4.6,0,-.3,-119,mat.silver,12);
cylinder(frontFrame,2,1.8,0,rulerBottom-.9,-119,mat.gold,6);
label(upperFrame,'LineMavericks',35,8,27,29.0,7,'#e1ded1','#252d2a');
// Sensor PCB and five downward-facing stations.
const sensors=part(1,front);box(sensors,109,1.5,15,0,-2,-130,mat.blue);
for(let i=0;i<5;i++){const x=(i-2)*23;box(sensors,5.2,3.8,7,x,-4.7,-131,mat.chip);sphere(sensors,1.8,x,-7.0,-132.5,new THREE.MeshStandardMaterial({color:'#216d9f',emissive:'#125286',emissiveIntensity:.3,roughness:.18}));sphere(sensors,1.3,x,-7,-129.4,mat.black);label(sensors,`S${i}`,8,3,x,-2.84,-136,'#174f94','#e7eddf',110).rotation.set(Math.PI/2,0,Math.PI);}
// One green power indicator and five individual red detection indicators,
// aligned with S0–S4 on the underside of the existing sensor PCB.
const ledGlowMap=texture(64,64,(ctx,w,h)=>{const gradient=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.25,'rgba(255,255,255,.65)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);});
function indicatorLED(x,z,color){
box(sensors,2.8,.6,1.9,x,-3.05,z,mat.chip);
const material=new THREE.MeshBasicMaterial({color:'#211615',toneMapped:false});
const lens=sphere(sensors,1.1,x,-3.8,z,material);lens.scale.y=.65;
const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:ledGlowMap,color,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending}));glow.position.set(x,-4.5,z);glow.scale.set(7,7,1);glow.visible=false;sensors.add(glow);
return {material,glow,color};
}
const irPowerLED=indicatorLED(51,-135,'#00ff45');
const irRedLEDs=Array.from({length:5},(_,i)=>indicatorLED((i-2)*23,-124.5,'#ff261b'));
const sensorTargets=new THREE.Group();sensors.add(sensorTargets);sensorTargets.visible=false;
for(let i=0;i<5;i++){const halo=new THREE.Mesh(new THREE.RingGeometry(6.2,6.55,40),new THREE.MeshBasicMaterial({color:'#85e2c5',transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}));halo.rotation.x=Math.PI/2;halo.position.set((i-2)*23,-11.8,-131);sensorTargets.add(halo);}
const testObject=new THREE.Mesh(new THREE.CircleGeometry(4.8,40),new THREE.MeshBasicMaterial({color:'#080c0e',side:THREE.DoubleSide}));testObject.rotation.x=Math.PI/2;testObject.position.set(0,-12.2,-131);testObject.visible=false;sensors.add(testObject);
// Functional header positions are illustrative; identify outputs by sensor
// position unless the real array's printed header order has been confirmed.
box(sensors,20,1,2.5,0,-.7,-124,mat.black);
for(const [i,name]of ['S0','S1','S2','S3','S4','VCC','GND'].entries()){const x=(i-3)*2.54;cylinder(sensors,.5,.35,x,-.6,-124,mat.gold,10);terminal(`IR:${name}`,1,[x,-.4,-124]);}
for(const x of [-48,48]){post(sensors,x,-.7,-127,2);screw(sensors,x,-3.2,-127);}
// Front caster under the exposed arm, not at the rear.
const caster=part(2,chassis);box(caster,24,2,39,0,rulerBottom-1,-78,mat.silver);const casterHousing=cylinder(caster,12,6,0,-4,-78,mat.silver,32);const casterBall=sphere(caster,10,0,-14,-78,mat.silver);sphere(caster,12,0,rulerY,-78,mat.silver).scale.y=.4;for(const z of [-94,-62]){cylinder(caster,2.6,.7,0,rulerTop+.35,z,mat.silver,20);screw(caster,0,rulerTop+1.05,z);}
// Two user-confirmed parallel cells: the assembled pack retains its footprint.
const battery=part(8,batteryLayer);
for(const y of [11.7,16.3]){box(battery,77,4.4,53,0,y,76,mat.silver);for(const z of [70,82])box(battery,1.8,2,3,39,y,z,mat.gold);}
box(battery,70,.2,43,0,18.61,76,mat.black);label(battery,'2 × 3.7 V · PARALLEL',49,7,0,18.8,72,'#30383a','#d2d9d3');label(battery,'3.7 V PACK / 4.2 V FULL',49,4.5,0,18.8,81,'#30383a','#adb5ad');box(battery,8,9.5,55,-21,14,76,mat.black);
for(const [name,z,color]of [['+',70,'#ed645b'],['-',82,'#20272a']]){cable(battery,[[39.5,11.7,z],[41.2,12,z],[41.2,16,z],[39.5,16.3,z]],color,.55);terminal(`BAT:${name}`,8,[41.2,16,z]);label(battery,name,3,3,32,18.85,z,'#30383a',name==='+'?'#ff8f84':'#d7e3e1');}
// A seated white plug/socket assembly near the front of the battery. The six
// illustrative contact channels are a visual approximation, not a pinout.
const jst=part(12,chassis);jst.position.set(24,lowerBoardTop,43);
const connectorWhite=m('#eeeada',.62,0),connectorPlug=m('#d8d7c9',.67,0);
box(jst,19,4.4,8,0,2.2,0,connectorWhite);
box(jst,16.4,4.2,6.5,0,6,0,connectorPlug);
box(jst,5.2,3.2,1.2,0,4.3,-4.1,connectorWhite);
box(jst,1.3,6.8,8,-8.85,3.4,0,connectorWhite);
box(jst,1.3,6.8,8,8.85,3.4,0,connectorWhite);
for(let i=0;i<6;i++){
const x=(i-2.5)*2.6;
box(jst,1.3,.12,1.8,x,8.15,0,mat.black);
cylinder(jst,.4,2.3,x,-1.15,2,mat.silver,8);
}
// Motor housings sit entirely below the lower board. A thin mounting plate
// meets its underside, and both wheels remain coaxial with the motor shafts.
const motorMountThickness=1;
const motorAxisY=lowerBoardBottom-motorMountThickness-17/2;
const drive=new THREE.Group();chassis.add(drive);const wheels=[];
for(const sign of [-1,1]){
const motor=part(sign<0?9:13,drive);
box(motor,24,17,23,sign*62,motorAxisY,94,mat.black);cylinder(motor,8.1,26,sign*48,motorAxisY,94,mat.silver,24,'x');cylinder(motor,3,18,sign*77,motorAxisY,94,mat.gold,16,'x');
for(let index=0;index<2;index++){const z=91+index*6;box(motor,2,1.2,2,sign*34,motorAxisY+3,z,mat.gold);terminal(`MOTOR_${sign<0?'A':'B'}:${index+1}`,sign<0?9:13,[sign*33.5,motorAxisY+3,z]);}
const wheel=part(sign<0?14:15,drive);wheel.position.set(sign*89,motorAxisY,94);wheels.push(wheel);
cylinder(wheel,24,21,0,0,0,mat.rubber,48,'x');cylinder(wheel,16,22,0,0,0,mat.white,32,'x');cylinder(wheel,6,23,0,0,0,mat.silver,24,'x');
for(let i=0;i<32;i++){const angle=i/32*Math.PI*2;const tread=box(wheel,22,3.2,4.2,0,Math.cos(angle)*23.8,Math.sin(angle)*23.8,mat.rubber);tread.rotation.x=-angle;}
for(let i=0;i<6;i++){const a=i*Math.PI/3;cylinder(wheel,2.4,22.8,0,Math.cos(a)*10,Math.sin(a)*10,mat.black,12,'x');}
box(frame,13,motorMountThickness,25,sign*63,lowerBoardBottom-motorMountThickness/2,94,mat.silver);
for(const z of [86,102]){
cylinder(frame,.65,3.2,sign*64,.9,z,mat.silver,12);
cylinder(frame,2.1,.7,sign*64,2.35,z,mat.silver,20);
screw(frame,sign*64,3.05,z);
}
}
// Keep the front support and the floor aligned with the lowered drive wheels.
const wheelContactY=new THREE.Box3().setFromObject(drive).min.y;
casterBall.position.y=wheelContactY+10;
const casterHousingTop=rulerBottom-2,casterHousingBottom=casterBall.position.y+7;
casterHousing.position.y=(casterHousingTop+casterHousingBottom)/2;
casterHousing.scale.y=(casterHousingTop-casterHousingBottom)/6;
// ESP32 in the existing controller socket footprint.
const esp=part(4,deck);const ex=-18,ez=40;
for(const z of [ez-12,ez+12]){
box(upperFrame,57,3,2.5,ex,31,z,mat.black);
for(let i=0;i<19;i++){
const x=ex+25.2-i*2.8;
cylinder(esp,.48,3,x,33,z,mat.gold,6);
cylinder(esp,.8,.1,x,35.81,z,mat.gold,16);
cylinder(esp,.4,.1,x,35.87,z,mat.black,12);
const name=(z<ez?esp32Left:esp32Right)[i],key=name==='GND'?(z<ez?'GND_L':i===0?'GND_R1':'GND_R2'):name;
terminal(`ESP:${key}`,4,[x,36.05,z]);
}
}
box(esp,58,1.5,28,ex,35,ez,mat.black);box(esp,24,2,17,ex+3,37,ez,mat.silver);label(esp,'ESP32',18,6,ex+3,38.1,ez,'#b5c1bd','#27352e');box(esp,8,3,8,ex-27,37,ez,mat.silver);box(esp,5,2,5,ex-29,37,ez,mat.black);chip(esp,6,6,ex-15,37,ez);box(esp,10,.1,17,ex+23,35.9,ez,mat.black);
pinRow(esp,[...esp32Left].reverse(),53.2,2,ex,35.82,ez-10.2);
pinRow(esp,[...esp32Right].reverse(),53.2,2,ex,35.82,ez+10.2);
for(let i=0;i<5;i++){box(esp,1.1,.18,18,ex+19+i*2,36.05,ez,mat.gold);if(i<4)box(esp,2,.18,1,ex+20+i*2,36.05,ez+(i%2===0?8.5:-8.5),mat.gold);}
// Driver board, switch, independent pushbuttons and user-confirmed 7805.
const driver=part(5,deck);box(driver,24,1.4,23,-18,31,86,mat.red);chip(driver,9,9,-18,32.5,86);
for(const [x,names,labelX]of [[-28,driverControlPins,-25.3],[-8,driverOutputPins,-10.7]])for(const [i,name]of names.entries()){const z=77.1+i*2.54;cylinder(driver,.65,1.3,x,32.4,z,mat.gold,8);terminal(`DRV:${name}`,5,[x,33.1,z]);label(driver,name,4.4,1.5,labelX,31.78,z,'#b83735','#fff0cb');}
label(driver,'TB6612',17,4,-18,32.0,95,'#b83735','#f1e3c2');
const power=part(6,deck);box(power,14,6,23,-42,32,86,mat.black);const rocker=box(power,11,4,18,-42,37,86,mat.black);rocker.rotation.x=.1;label(power,'I   O',7,9,-42,39.6,86,'#1b2223','#e0e7de');
for(const [name,z]of [['IN',81],['OUT',91]]){box(power,2,4,3,-42,27.2,z,mat.gold);terminal(`SW:${name}`,6,[-42,25.2,z]);}
for(const x of [25,42]){
const left=x===25,id=left?7:16,key=left?'L':'R',gpio=left?32:33,button=part(id,deck);
box(button,13,2,13,x,31,87,mat.silver);cylinder(button,4.5,3,x,33.5,87,mat.black,24);
// In this four-leg switch model, each x-side is an internally common pair.
// Pressing the button joins the two opposite sides.
for(const dx of [-5,5])for(const dz of [-5,5])cylinder(button,.7,1,x+dx,32.6,87+dz,mat.silver,8);
terminal(`BTN_${key}:SIGNAL`,id,[x-5,33.15,82]);terminal(`BTN_${key}:GND`,id,[x+5,33.15,92]);
// A separate axial 10 kΩ pull-up for each button, mounted on the existing deck.
cylinder(button,1.1,6,x,31,73,m('#cbbb91'),20,'x');
for(const [offset,color,width]of [[-1.8,'#713d21',.45],[-.6,'#191b1a',.45],[.6,'#e17d29',.45],[2.1,'#c8aa62',.4]])cylinder(button,1.12,width,x+offset,31,73,m(color),20,'x');
for(const dx of [-5.25,5.25])box(button,4.5,.45,.45,x+dx,31,73,mat.silver);
terminal(`PU_${key}:VCC`,id,[x+7.5,31,73]);terminal(`PU_${key}:SIGNAL`,id,[x-7.5,31,73]);
label(button,'10 kΩ',8,2.3,x,28.95,76,'#8b4d2c','#f0dfb4');
label(button,`CAL ${left?1:2} / G${gpio}`,14,2.5,x,28.95,98,'#8b4d2c','#f0dfb4');
}
const regulator=part(10,deck);box(regulator,10,2.5,11,7,32,85,mat.black);box(regulator,10,1,7,7,32.8,77,mat.silver);cylinder(regulator,1.65,1.2,7,33.4,77,mat.black,16);for(let i=-1;i<=1;i++)box(regulator,.8,.8,9,7+i*2.5,30.3,94,mat.silver);
for(const [index,name]of ['IN','GND','OUT'].entries())terminal(`REG:${name}`,10,[4.5+index*2.5,30.65,98.5]);
label(regulator,'7805',8,3,7,33.3,85,'#182025','#e3e7da');
// Display in the free area to the right of the ESP32, above both buttons.
const oled=part(11,deck);box(oled,27,1.5,27,34,33.7,43,mat.blue);for(const x of [23,45])for(const z of [32,54])post(oled,x,31.3,z,4);box(oled,23,1.2,16,34,35.2,45,mat.black);
const screen=texture(512,256,(c,W,H)=>{c.fillStyle='#020609';c.fillRect(0,0,W,H);});
const screenMesh=plane(oled,21,14,34,35.85,45,screen);screenMesh.material=new THREE.MeshBasicMaterial({map:screen});for(let i=0;i<4;i++){cylinder(oled,.7,1,29+i*3.2,35,32,mat.gold,8);terminal(`OLED:${oledPins[i]}`,11,[29+i*3.2,35.6,32]);}
pinRow(oled,oledPins,12.8,2.3,33.8,34.52,34.6,'#174f94');
let powered=false,detectedSensor=-1;
function setIndicator(led,on){led.material.color.set(on?led.color:'#201b1b');led.glow.visible=on;}
function drawOLED(){
const ctx=screen.image.getContext('2d');ctx.fillStyle='#020609';ctx.fillRect(0,0,512,256);
if(powered){ctx.fillStyle='#f6dd46';ctx.font='bold 40px monospace';ctx.fillText(detectedSensor<0?'READY':`S${detectedSensor} DETECTED`,24,55);ctx.fillStyle='#41bdf6';ctx.font='23px monospace';ctx.fillText('IR ARRAY / ONLINE',24,108);
for(let i=0;i<5;i++){ctx.fillStyle=i===detectedSensor?'#ff3a30':'#143244';ctx.fillRect(28+i*89,145,60,43);ctx.fillStyle='#41bdf6';ctx.font='18px monospace';ctx.fillText(`S${i}`,45+i*89,215);}}
screen.needsUpdate=true;
}
function displaySimulation(){
const outputs=irOutputs(powered,detectedSensor);setIndicator(irPowerLED,outputs.powered);irRedLEDs.forEach((led,i)=>setIndicator(led,outputs.red[i]));drawOLED();
rocker.rotation.x=powered?-.14:.14;
document.querySelector('#togglePower').setAttribute('aria-pressed',String(powered));document.querySelector('#powerState').textContent=powered?'ON':'OFF';
const panel=document.querySelector('#simulationPanel');panel.dataset.power=powered?'on':'off';
document.querySelector('#simulationStatus').textContent=powered?'OLED on · green IR power LED on':'OLED off · IR array off';
document.querySelector('#sensorStatus').textContent=!powered?'Switch on Car power to test the sensors.':detectedSensor<0?'Underside view: hover inside a sensor ring.':`S${detectedSensor} detected · GPIO${[25,26,27,14,12][detectedSensor]}`;
for(let i=0;i<5;i++){const indicator=document.querySelector(`#sensorReadout${i}`);indicator.classList.toggle('detected',outputs.red[i]);indicator.setAttribute('aria-label',`S${i} ${outputs.red[i]?'red LED on':'red LED off'}`);}
const badge=annotationEls?.get(6);if(badge)badge.setAttribute('aria-pressed',String(powered));
}
function setDetection(index,point=null){
const next=irOutputs(powered,index).active;testObject.visible=next>=0;
if(next>=0)testObject.position.set(point?.x??(next-2)*23,-12.2,point?.z??-131);
if(next!==detectedSensor){detectedSensor=next;displaySimulation();}
}
function setPower(value){powered=Boolean(value);detectedSensor=-1;testObject.visible=false;displaySimulation();}
function makeArenaCar(){
const root=car.clone(true),originals=[],copies=[],nodeCopies=new Map(),materials=new Map();car.traverse(node=>originals.push(node));root.traverse(node=>copies.push(node));originals.forEach((node,i)=>nodeCopies.set(node,copies[i]));
const harness=wires.clone(true);harness.traverse(node=>{if(node.geometry)node.geometry=node.geometry.clone();});root.add(harness);
root.traverse(node=>{if(!node.material)return;const copyMaterial=original=>{if(!materials.has(original))materials.set(original,original.clone());return materials.get(original);};node.material=Array.isArray(node.material)?node.material.map(copyMaterial):copyMaterial(node.material);});
nodeCopies.get(sensorTargets).visible=false;nodeCopies.get(testObject).visible=false;
const copyLED=original=>({material:materials.get(original.material),glow:nodeCopies.get(original.glow),color:original.color});
return {root,wheelContactY,screenMesh:nodeCopies.get(screenMesh),leftWheel:nodeCopies.get(parts.get(14)),rightWheel:nodeCopies.get(parts.get(15)),rocker:nodeCopies.get(rocker),greenLED:copyLED(irPowerLED),redLEDs:irRedLEDs.map(copyLED)};
}
// Put every removable component directly under the model root. This prevents
// wheels, motors or circuit boards inheriting another component's separation.
const assembledPositions=new Map();
for(const [id,group]of parts){if(id===3)continue;car.attach(group);assembledPositions.set(id,group.position.clone());}
const body=new THREE.Group();body.userData.partId=3;car.add(body);for(const group of [chassis,deck,front,batteryLayer])body.attach(group);parts.set(3,body);
const separationOffsets=new Map(Object.entries({
1:[0,30,-70],2:[-70,-40,-20],4:[-100,90,-15],5:[-65,110,75],6:[-115,55,75],7:[95,65,100],8:[0,55,110],9:[-60,-30,0],10:[55,85,80],11:[100,100,-30],12:[0,65,-45],13:[60,-30,0],14:[-110,-35,0],15:[110,-35,0],16:[125,70,100]
}).map(([id,offset])=>[Number(id),new THREE.Vector3(...offset)]));
// Each mapped wire ends at a named terminal. Keep the harness outside car so
// changing its visibility never changes the camera's model bounds.
const wires=new THREE.Group();scene.add(wires);let wireFilter='all';
function portPosition(name){const port=terminals.get(name);if(!port)throw new Error(`Missing wiring terminal: ${name}`);return parts.get(port.partId).localToWorld(port.point.clone());}
function wirePath(net,index){
const a=portPosition(net.from),b=portPosition(net.to),A=a.toArray(),B=b.toArray(),height=Math.max(a.y,b.y)+8+(index%4)*1.3;
if(net.route==='sensor'||net.route==='sensor-power'){
const right=net.route==='sensor-power',edge=right?59:-57-(index%6)*1.35;
const sensor=right?b:a,controller=right?a:b,points=[sensor.toArray(),[sensor.x,-.5,-111],[edge,9,-86],[edge,18,-18],[edge,height,17],[controller.x,height,controller.z-6],controller.toArray()];
return right?points.reverse():points;
}
if(net.route==='battery-switch'){const gap=Math.max(a.y+7,b.y-1);return [A,[50,a.y+6,a.z+8],[54,gap,114],[-42,gap,114],[-42,b.y,99],B];}
if(net.route==='battery-ground')return [A,[53,a.y+5,a.z+3],[59,a.y+6,112],[59,height,116],[b.x,height,108],B];
if(net.route==='switched-supply')return [A,[a.x,a.y,110],[a.x,height,115],[b.x,height,115],[b.x,height,b.z+3],B];
if(net.route==='esp-pack-feed')return [A,[-57,a.y,109],[-59,height,109],[-59,height,23],[b.x,height,23],B];
if(net.route==='button-pullup')return [A,[a.x,height,a.z-5],[15,height,63],[b.x,height,68],B];
if(net.route==='button-bias'){const lift=Math.max(a.y,b.y)+.8;return [A,[a.x,lift,a.z+3],[b.x,lift,b.z-2],B];}
if(net.route==='button-signal')return [A,[a.x,height,a.z-6],[a.x,height,64],[b.x,height,b.z-6],B];
if(net.route==='button-ground')return [A,[a.x,height,a.z+6],[b.x,height,99],[b.x,height,b.z+4],B];
if(net.route==='motor-output'){
const edge=net.side*69,back=122+(index%2)*3;
return [A,[a.x,height,a.z+5],[edge,height,back],[edge,b.y-2,back],[b.x,b.y-2,b.z+6],B];
}
if(net.route==='oled')return [A,[a.x,height,a.z+3],[(a.x+b.x)/2,height+2,25-(index%4)*2],[b.x,height,b.z-2],B];
return [A,[a.x,height,a.z+3],[(a.x+b.x)/2,height+2,(a.z+b.z)/2],[b.x,height,b.z-3],B];
}
function updateMappedWires(){
for(const mesh of [...wires.children]){wires.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
car.updateMatrixWorld(true);
const detached=[...separationOffsets.keys()].some(id=>separationAmount(id)>.001);
const shown=connections.filter(net=>wireFilter==='all'||net.group===wireFilter);
for(const [index,net]of shown.entries()){
const curve=new THREE.CatmullRomCurve3(wirePath(net,index).map(point=>new THREE.Vector3(...point)),false,'centripetal');
const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,90,net.group==='power'?.62:net.route==='motor-output'?.52:.39,6,false),m(net.color,.65,0));
mesh.name=net.id;wires.add(mesh);
}
wires.visible=!detached&&wireFilter!=='none';
const needsCheck=shown.some(net=>net.check||net.supplyCheck),note=document.querySelector('#wireNote');note.textContent=detached?'Wires hidden while components are detached':wireFilter==='none'?'Wiring hidden':`${shown.length} solid wires · ${needsCheck?'voltage notes in Connections':'named terminal connections'}`;
note.classList.toggle('needs-check',!detached&&needsCheck&&wireFilter!=='none');
}
// A restrained floor grid helps communicate depth without hiding the underside.
const ground=new THREE.Group();scene.add(ground);const groundMesh=new THREE.Mesh(new THREE.PlaneGeometry(1400,1400),new THREE.ShadowMaterial({opacity:.19}));groundMesh.rotation.x=-Math.PI/2;groundMesh.position.y=wheelContactY-.3;groundMesh.receiveShadow=true;ground.add(groundMesh);
const grid=new THREE.GridHelper(650,26,0x4b6c67,0x34504c);grid.position.y=wheelContactY-.5;grid.material.transparent=true;grid.material.opacity=.23;ground.add(grid);
const arrow=new THREE.Group();arrow.position.set(0,wheelContactY+.3,-165);ground.add(arrow);const arrowShape=new THREE.Shape();arrowShape.moveTo(0,-10);arrowShape.lineTo(-6,0);arrowShape.lineTo(-2,0);arrowShape.lineTo(-2,13);arrowShape.lineTo(2,13);arrowShape.lineTo(2,0);arrowShape.lineTo(6,0);arrowShape.closePath();const arrowMesh=new THREE.Mesh(new THREE.ShapeGeometry(arrowShape),new THREE.MeshBasicMaterial({color:'#7bc7ad',side:THREE.DoubleSide,transparent:true,opacity:.6}));arrowMesh.rotation.x=-Math.PI/2;arrow.add(arrowMesh);
// Numbered DOM annotations remain crisp at any zoom level.
const anchors={1:[0,-7,-130],2:[0,casterBall.position.y,-78],3:[0,rulerTop,-45],4:[-18,43,40],5:[-18,38,86],6:[-42,42,86],7:[25,40,87],8:[0,17,104],9:[-55,motorAxisY+10,94],10:[7,39,82],11:[34,43,43],12:[24,12,40],13:[55,motorAxisY+10,94],14:[-89,motorAxisY+28,94],15:[89,motorAxisY+28,94],16:[42,40,87]};
const annotationEls=new Map(),partButtons=new Map();const labels=document.querySelector('#labels'),list=document.querySelector('#parts');
for(const item of info){const b=document.createElement('button');b.className='badge';b.textContent=item.id;b.title=item.id===6?'Toggle car power':item.title;b.setAttribute('aria-label',item.id===6?'Toggle car power on model':item.title);b.addEventListener('click',()=>{select(item.id);if(item.id===6)setPower(!powered);});labels.appendChild(b);annotationEls.set(item.id,b);
const row=document.createElement('button');row.className='part';row.setAttribute('aria-pressed','false');row.innerHTML=`<span class="part-no">${item.id.toString().padStart(2,'0')}</span><span><div class="part-title">${item.title}</div><div class="part-location">${item.location}</div><div class="part-desc">${item.detail}</div></span>`;row.addEventListener('click',()=>select(item.id));list.appendChild(row);partButtons.set(item.id,row);}
const selectionBox=new THREE.BoxHelper(esp,0xffcb78);selectionBox.material.depthTest=false;selectionBox.material.transparent=true;selectionBox.material.opacity=.7;selectionBox.visible=false;selectionBox.renderOrder=5;scene.add(selectionBox);
let selected=null,explode=0,layerExplode=0,showLabels=true,transition=null,anySeparated=false;
const separationOverrides=new Map();
const upperLayerIds=new Set([4,5,6,7,10,11,16]);
function layerLift(id){return layerExplode*(upperLayerIds.has(id)?48:id===8?17:0);}
function separationAmount(id){return separationOverrides.has(id)?separationOverrides.get(id):explode;}
function updateDetachButton(){const button=document.querySelector('#detachSelected');button.disabled=!selected||selected===3;button.textContent=selected===3?'Use layer slider':selected&&separationAmount(selected)>.01?'Attach selected':'Detach selected';document.querySelector('#focusPart').disabled=!selected;}
function applySeparation(){
anySeparated=layerExplode>.001;
// Layer separation moves the upper perfboard and its installed electronics
// together. Component separation is added independently to that layer pose.
deck.position.y=layerExplode*48;
for(const [id,offset]of separationOffsets){const amount=separationAmount(id),lift=layerLift(id);parts.get(id).position.copy(assembledPositions.get(id)).addScaledVector(offset,amount);parts.get(id).position.y+=lift;if(amount>.001)anySeparated=true;const item=info.find(part=>part.id===id);partButtons.get(id).querySelector('.part-location').textContent=item.location+(amount>.001?' · separated':lift>.001?' · layer raised':'');}
updateMappedWires();
document.querySelector('#layersValue').textContent=`${Math.round(layerExplode*100)}%`;
document.querySelector('#explodeValue').textContent=`${Math.round(explode*100)}%${separationOverrides.size?' · custom':''}`;
document.querySelector('#assemblyStatus').textContent=[...separationOffsets.keys()].some(id=>separationAmount(id)>.001)?'COMPONENTS SEPARATED / WIRES HIDDEN':layerExplode>.001?'LAYERS SEPARATED / 16 COMPONENTS':'ASSEMBLED / 16 COMPONENTS';
updateDetachButton();frameModel();
}
function select(id){selected=id;for(const [key,button]of partButtons){button.classList.toggle('active',key===id);button.setAttribute('aria-pressed',String(key===id));annotationEls.get(key).classList.toggle('active',key===id);}const item=info.find(p=>p.id===id);document.querySelector('#partKicker').textContent=`COMPONENT ${String(id).padStart(2,'0')} / ${item.location.toUpperCase()}`;document.querySelector('#partTitle').textContent=item.title;document.querySelector('#partDetail').textContent=item.detail;selectionBox.setFromObject(parts.get(id));selectionBox.visible=true;partButtons.get(id).scrollIntoView({block:'nearest',behavior:'smooth'});updateDetachButton();}
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),localHoverRay=new THREE.Ray(),sensorInverse=new THREE.Matrix4(),localCamera=new THREE.Vector3();let pointerDown=null,pointerIsDown=false,lastHoverPointer=null;
function updateIRHover(){
sensors.updateWorldMatrix(true,false);sensorInverse.copy(sensors.matrixWorld).invert();localCamera.copy(camera.position).applyMatrix4(sensorInverse);
sensorTargets.visible=powered&&localCamera.y<-12;
if(!powered||pointerIsDown||!lastHoverPointer){setDetection(-1);return;}
const rect=renderer.domElement.getBoundingClientRect();pointer.set((lastHoverPointer.x-rect.left)/rect.width*2-1,-(lastHoverPointer.y-rect.top)/rect.height*2+1);
camera.updateMatrixWorld();ray.setFromCamera(pointer,camera);localHoverRay.copy(ray.ray).applyMatrix4(sensorInverse);
const detection=detectSensorBelow(localHoverRay);setDetection(detection?.index??-1,detection);
renderer.domElement.style.cursor=detection?'crosshair':'grab';
}
renderer.domElement.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')lastHoverPointer={x:e.clientX,y:e.clientY};});
renderer.domElement.addEventListener('pointerleave',()=>{lastHoverPointer=null;setDetection(-1);});
renderer.domElement.addEventListener('pointercancel',()=>{pointerIsDown=false;lastHoverPointer=null;setDetection(-1);});
renderer.domElement.addEventListener('pointerdown',e=>{pointerDown={x:e.clientX,y:e.clientY};pointerIsDown=true;setDetection(-1);transition=null;});
controls.addEventListener('start',()=>{document.querySelector('#viewName').textContent='Free orbit view';document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('active'));});
renderer.domElement.addEventListener('pointerup',e=>{pointerIsDown=false;if(!pointerDown||Math.hypot(e.clientX-pointerDown.x,e.clientY-pointerDown.y)>5)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hits=ray.intersectObject(car,true);for(const hit of hits){let o=hit.object;while(o&&o!==car){if(o.userData.partId){select(o.userData.partId);if(o.userData.partId===6)setPower(!powered);return;}o=o.parent;}}});
function fitDistance(){const vertical=THREE.MathUtils.degToRad(camera.fov),horizontal=2*Math.atan(Math.tan(vertical/2)*camera.aspect),bounds=new THREE.Box3().setFromObject(car).getBoundingSphere(new THREE.Sphere());return Math.max(173,bounds.radius+18)/Math.sin(Math.min(vertical,horizontal)/2);}
function frameModel(){const center=new THREE.Box3().setFromObject(car).getCenter(new THREE.Vector3()),direction=camera.position.clone().sub(controls.target).normalize();controls.enableDamping=false;controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,fitDistance());controls.update();controls.enableDamping=true;}
const views={perspective:{pos:[265,285,340],target:[0,8,-8],title:'Perspective view'},top:{pos:[0,425,1],target:[0,0,-12],title:'Top view · front at the top'},underside:{pos:[0,-415,-30],target:[0,0,-12],title:'Underside view · front at the top'}};
function setView(name){const v=views[name],baseTarget=new THREE.Vector3(...v.target),target=anySeparated?new THREE.Box3().setFromObject(car).getCenter(new THREE.Vector3()):baseTarget;controls.autoRotate=false;document.querySelector('#toggleSpin').setAttribute('aria-pressed','false');const to=new THREE.Vector3(...v.pos).sub(baseTarget).normalize().multiplyScalar(fitDistance()).add(target);transition=null;controls.enableDamping=false;camera.position.copy(to);controls.target.copy(target);controls.update();controls.enableDamping=true;document.querySelector('#viewName').textContent=v.title;for(const b of document.querySelectorAll('[data-view]'))b.classList.toggle('active',b.dataset.view===name);}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
document.querySelector('#toggleLabels').addEventListener('click',e=>{showLabels=!showLabels;e.currentTarget.setAttribute('aria-pressed',String(showLabels));labels.classList.toggle('hidden',!showLabels);});
document.querySelector('#toggleSpin').addEventListener('click',e=>{transition=null;controls.autoRotate=!controls.autoRotate;e.currentTarget.setAttribute('aria-pressed',String(controls.autoRotate));});
document.querySelector('#explode').addEventListener('input',e=>{explode=Number(e.target.value)/100;separationOverrides.clear();applySeparation();});
document.querySelector('#layers').addEventListener('input',e=>{layerExplode=Number(e.target.value)/100;applySeparation();});
document.querySelector('#detachSelected').addEventListener('click',()=>{if(!selected||selected===3)return;separationOverrides.set(selected,separationAmount(selected)>.01?0:1);applySeparation();});
function focusSelectedPart(){if(!selected)return;const bounds=new THREE.Box3().setFromObject(parts.get(selected)),center=bounds.getCenter(new THREE.Vector3()),radius=bounds.getBoundingSphere(new THREE.Sphere()).radius,direction=camera.position.clone().sub(controls.target).normalize(),vertical=THREE.MathUtils.degToRad(camera.fov),horizontal=2*Math.atan(Math.tan(vertical/2)*camera.aspect),distance=Math.max(controls.minDistance,(radius+8)/Math.sin(Math.min(vertical,horizontal)/2));controls.enableDamping=false;controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,distance);controls.update();controls.enableDamping=true;document.querySelector('#viewName').textContent=`Focused · ${info.find(item=>item.id===selected).title}`;document.querySelectorAll('[data-view]').forEach(button=>button.classList.remove('active'));}
document.querySelector('#focusPart').addEventListener('click',focusSelectedPart);
document.querySelector('#togglePower').addEventListener('click',()=>setPower(!powered));
document.querySelector('#testIR').addEventListener('click',()=>{setView('underside');select(1);focusSelectedPart();});
document.querySelector('#reassemble').addEventListener('click',()=>{explode=0;layerExplode=0;separationOverrides.clear();document.querySelector('#explode').value='0';document.querySelector('#layers').value='0';applySeparation();});
function showPinDiagram(kind){
const isWiring=kind==='wiring',isEsp=kind==='esp32';
const reference=isWiring?{title:'Connections · GPIO map',status:'Your GPIO assignments · confirmed 3.7 V parallel battery',note:'All connections use solid 3D wires. Supply and signal voltage limitations are listed below.',diagram:wiringGuide(),footer:'Reference: <a href="https://learn.sparkfun.com/tutorials/tb6612fng-hookup-guide/board-overview" target="_blank" rel="noopener">TB6612 signals and supplies</a> · <a href="https://www.st.com/resource/en/datasheet/l78.pdf" target="_blank" rel="noopener">7805 regulator</a> · <a href="https://toshiba.semicon-storage.com/info/docget.jsp?did=10660&amp;prodName=TB6612FNG" target="_blank" rel="noopener">TB6612 operating limits</a> · <a href="https://documentation.espressif.com/esp32_datasheet_en.html" target="_blank" rel="noopener">ESP32 electrical specifications</a>'}:pinDiagram(kind);
document.querySelector('#pinTitle').textContent=reference.title;document.querySelector('#pinStatus').textContent=isEsp?'Your supplied ESP32 pinout image':reference.status;document.querySelector('#pinStatus').classList.remove('pending');document.querySelector('#pinNote').textContent=isEsp?'Original reference supplied by you. Antenna at the top, USB at the bottom. The 3D controller is rotated so its USB points left.':reference.note;document.querySelector('#pinDialog').classList.toggle('reference-wide',isEsp);const content=document.querySelector('#pinContent');content.classList.toggle('reference-content',isEsp);content.innerHTML=isEsp?`<img class="provided-pinout" alt="Your supplied correct ESP-WROOM-32 development board 38-pin pinout" src="${esp32ReferenceImage}"><details class="label-reference"><summary>Readable board-label diagram</summary><div>${reference.diagram}</div></details>`:reference.diagram;document.querySelector('#pinFooter').innerHTML=reference.footer;for(const button of document.querySelectorAll('[data-pin-tab]')){const active=button.dataset.pinTab===kind;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));}}
document.querySelector('#pinLabels').addEventListener('click',()=>{showPinDiagram(selected===7||selected===16?'buttons':selected===11?'oled':selected===10?'regulator':'esp32');document.querySelector('#pinDialog').showModal();});
document.querySelector('#connections').addEventListener('click',()=>{showPinDiagram('wiring');document.querySelector('#pinDialog').showModal();});
document.querySelector('#wireFilter').addEventListener('change',e=>{wireFilter=e.target.value;updateMappedWires();});
document.querySelectorAll('[data-pin-tab]').forEach(button=>button.addEventListener('click',()=>showPinDiagram(button.dataset.pinTab)));
document.querySelector('#closePins').addEventListener('click',()=>document.querySelector('#pinDialog').close());
document.querySelector('#saveImage').addEventListener('click',()=>{
renderer.render(scene,camera);const image=document.createElement('canvas');image.width=renderer.domElement.width;image.height=renderer.domElement.height;const ctx=image.getContext('2d'),s=image.width/host.clientWidth;ctx.fillStyle='#142327';ctx.fillRect(0,0,image.width,image.height);ctx.drawImage(renderer.domElement,0,0);ctx.scale(s,s);ctx.fillStyle='#85e2c5';ctx.font='600 11px sans-serif';ctx.fillText('LINEMAVERICKS / YOUR CAR IN 3D',24,28);ctx.fillStyle='#b4c8bd';ctx.font='11px sans-serif';ctx.fillText('Photo-based placement model · approximate geometry',24,47);
if(showLabels)for(const [id,el]of annotationEls){if(el.style.display==='none')continue;const x=parseFloat(el.style.left),y=parseFloat(el.style.top);ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.fillStyle=id===selected?'#ffbe57':'#1c3034';ctx.fill();ctx.strokeStyle='#bca57c';ctx.stroke();ctx.fillStyle=id===selected?'#152327':'#ffcf88';ctx.font='11px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(id),x,y);}
ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#8ba89a';ctx.font='10px sans-serif';ctx.fillText('Layout illustration · dimensions and electrical connections unverified',24,host.clientHeight-20);const data=image.toDataURL('image/png');document.querySelector('#exportPreview').src=data;document.querySelector('#exportDownload').href=data;document.querySelector('#exportDialog').showModal();});
document.querySelector('#closeExport').addEventListener('click',()=>document.querySelector('#exportDialog').close());
const resize=()=>{const {width,height}=host.getBoundingClientRect();if(width<=0||height<=0)return;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();camera.position.sub(controls.target).normalize().multiplyScalar(fitDistance()).add(controls.target);};new ResizeObserver(resize).observe(host);resize();
const projected=new THREE.Vector3();let last=performance.now();
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.05);last=now;if(arena?.active){arena.update(dt);return;}if(transition){let t=Math.min((now-transition.start)/650,1);t=1-Math.pow(1-t,3);camera.position.lerpVectors(transition.from,transition.to,t);controls.target.lerpVectors(transition.fromTarget,transition.toTarget,t);if(t>=1)transition=null;}
controls.update(dt);updateIRHover();ground.visible=camera.position.y>-12&&!anySeparated;if(selected){selectionBox.setFromObject(parts.get(selected));}
if(showLabels){const placed=[];for(const item of info){projected.fromArray(anchors[item.id]);const offset=separationOffsets.get(item.id);if(offset)projected.addScaledVector(offset,separationAmount(item.id));projected.y+=layerLift(item.id);projected.project(camera);const el=annotationEls.get(item.id);let x=(projected.x*.5+.5)*host.clientWidth,y=(-projected.y*.5+.5)*host.clientHeight;const under=camera.position.y<-15;const upperPart=upperLayerIds.has(item.id);let visible=projected.z>-1&&projected.z<1&&x>14&&x<host.clientWidth-14&&y>55&&y<host.clientHeight-90&&!(under&&upperPart&&separationAmount(item.id)<.12&&layerExplode<.12)&&!(item.id===1&&powered&&sensorTargets.visible);if(visible){for(const p of placed){if(Math.abs(p.x-x)<26&&Math.abs(p.y-y)<26)y=p.y-28;}placed.push({x,y});}el.style.display=visible?'grid':'none';el.style.left=`${x}px`;el.style.top=`${y}px`;}}
renderer.render(scene,camera);}
updateMappedWires();setPower(false);arena=createArena({carModel:makeArenaCar()});document.querySelector('#loading').classList.add('hidden');requestAnimationFrame(animate);
// Expose only a small readiness signal for diagnostics; the model is fully local.
renderer.domElement.setAttribute('aria-label','3D model: rotate, zoom or click to inspect components');renderer.domElement.tabIndex=0;renderer.domElement.addEventListener('keydown',e=>{if(e.key==='1')setView('perspective');if(e.key==='2')setView('top');if(e.key==='3')setView('underside');if(e.key==='Escape'){selected=null;selectionBox.visible=false;for(const b of partButtons.values()){b.classList.remove('active');b.setAttribute('aria-pressed','false');}for(const b of annotationEls.values())b.classList.remove('active');document.querySelector('#partTitle').textContent='Explore your build';document.querySelector('#partDetail').textContent='Select any part to detach it, or separate all components with the slider.';updateDetachButton();}});
}
