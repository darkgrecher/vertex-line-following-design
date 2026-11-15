import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {ARENA,COMBINED_ZONES,surfaceAt,createCourse,ArenaDrive} from './arena-physics.js';
import {createDextronCourse,paintDextronMat} from './dextron.js';
import dextronReference from './assets/dextron-reference.png';
import {makeArenaLights,SpinCalibration,prepareCalibrationPose} from './arena-calibration.js';
import {addArenaLighting} from './arena-lighting.js';
import {insideArena,placeDrive} from './arena-placement.js';
import {createSketchPanel} from './sketch/panel.js';
import {setupArenaPanels} from './arena-panels.js';

export function createArena({carModel}){
const courses={standard:createCourse(),dextron:createDextronCourse()};let course=courses.standard;
const drive=new ArenaDrive(course),page=document.querySelector('#arenaPage'),host=document.querySelector('#arenaViewport');
let active=false,booted=false,running=false,powered=false,renderer,scene,camera,orbit,holder,matTexture,textureCanvas,screenTexture,screenContext,trailGeometry,trailLine,trailCount=0,accumulator=0,uiClock=0,view='overview',lastOLED='',lastStatus='';
let lightingRig=null,lightingRevision=0;
let dragState=null,manuallyPlaced=false,runAfterCalibration=true,placementRing;
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),matPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-.001),matPoint=new THREE.Vector3(),projectedCar=new THREE.Vector3();
const lightSettings=makeArenaLights(),calibration=new SpinCalibration();
const sensorSpots=[],trailData=new Float32Array(4000*3),desiredPosition=new THREE.Vector3(),desiredTarget=new THREE.Vector3();
const styleSelect=document.querySelector('#arenaStyle'),runButton=document.querySelector('#arenaStart');
drive.signalMapper=(sample,i)=>calibration.map(sample,i,lightSettings,drive.surfaceStyle);
course=styleSelect.value==='dextron'?courses.dextron:courses.standard;drive.course=course;drive.surfaceStyle=styleSelect.value;drive.reset();prepareCalibrationPose(drive);
const headerTitle=document.querySelector('#pageTitle'),originalTitle=headerTitle.textContent,headerNote=document.querySelector('.header-note'),originalNote=headerNote.innerHTML;
const number=(id,value)=>document.querySelector(id).textContent=value;
number('#arenaLength',`${course.length.toFixed(1)} m course`);
const lightInputs=['#arenaLightTarget','#arenaLightPreset','#arenaLightColor','#arenaLightIntensity','#arenaAmbientIR'].map(id=>document.querySelector(id));
function activatePanel(name){for(const panel of page.querySelectorAll('[data-arena-panel]'))panel.hidden=panel.dataset.arenaPanel!==name;for(const tab of page.querySelectorAll('[data-arena-panel-tab]')){const selected=tab.dataset.arenaPanelTab===name;tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));}page.querySelector('.arena-panel-scroll').scrollTop=0;}
function selectedLights(){const target=document.querySelector('#arenaLightTarget').value;return target==='all'?lightSettings:[lightSettings[Number(target)]];}
function syncLightControls(){
const lights=selectedLights(),first=lights[0],mixed=lights.some(light=>light.color!==first.color),preset=document.querySelector('#arenaLightPreset');document.querySelector('#arenaLightColor').value=first.color;preset.value=!mixed&&[...preset.options].some(option=>option.value===first.color)?first.color:'custom';
const intensity=Math.round(lights.reduce((sum,light)=>sum+light.intensity,0)/lights.length*100),ir=Math.round(lights.reduce((sum,light)=>sum+light.ir,0)/lights.length*100);document.querySelector('#arenaLightIntensity').value=intensity;number('#arenaLightIntensityValue',`${intensity}%`);document.querySelector('#arenaAmbientIR').value=ir;number('#arenaAmbientIRValue',`${ir}%`);
document.querySelector('#arenaLightSwatches').replaceChildren(...lightSettings.map((light,i)=>{const swatch=document.createElement('span'),color=document.createElement('i');color.style.background=light.color;swatch.append(color,`L${i+1} · ${Math.round(light.intensity*100)}%`);return swatch;}));
}
function changeLight(property,value){
if(sketch.isCode()){
  for(const light of selectedLights()) light[property]=value;
  lightingRig?.apply();
  sketch.setLighting(lightSettings);
  syncLightControls();
  return;
}
if(calibration.phase==='spinning'&&running)return;
if(calibration.phase==='spinning')calibration.reset();
for(const light of selectedLights())light[property]=value;
lightingRevision++;calibration.invalidate();running=false;accumulator=0;drive.left=0;drive.right=0;lightingRig?.apply();drive.readSensors();syncLightControls();if(booted){updateCar();updateUI();}
}

function canPlace(){return active&&!running&&view!=='follow';}
function cancelDrag(){
const previous=dragState;dragState=null;document.querySelector('#arenaPlacementHint').hidden=true;
if(booted){const canvas=renderer.domElement;if(previous&&canvas.hasPointerCapture(previous.id))canvas.releasePointerCapture(previous.id);orbit.enabled=view!=='follow';placementRing.visible=false;canvas.style.cursor='';updateCar();updatePlacementUI();}
}
function updatePlacementUI(){
const allowed=canPlace()&&!dragState;for(const id of ['#arenaCalibrateHere','#arenaHeading'])document.querySelector(id).disabled=!allowed;
number('.arena-gesture',canPlace()?'Drag car to move · Scroll to zoom':view==='follow'?'Space to pause / resume · R to reset':'Drag to orbit · Scroll to zoom · Space to pause');
number('#arenaHeadingValue',`${Math.round(((drive.heading*180/Math.PI)%360+360)%360)}°`);if(document.activeElement!==document.querySelector('#arenaHeading'))document.querySelector('#arenaHeading').value=Math.round(((drive.heading*180/Math.PI)%360+360)%360/5)*5;
document.querySelector('#arenaCalibrateHere').hidden=sketch.isCode();
number('#arenaPlacementMessage',running?'Pause the simulation to move the car.':view==='follow'?'Switch to Overview or Top down to move the car.':dragState?'Drag the car onto the mat and release to place it. Press Esc to cancel.':manuallyPlaced?`Placed at X ${drive.x.toFixed(2)} m, Z ${drive.z.toFixed(2)} m. ${sketch.isCode()?'Use your sketch to recalibrate if needed.':calibration.ready?'Calibration ready; Resume begins driving.':'Calibrate here before driving.'}`:'Grab the car and drag it to a new location on the mat. You can also adjust its heading.');
}
function pointOnMat(event){const bounds=renderer.domElement.getBoundingClientRect();pointer.set((event.clientX-bounds.left)/bounds.width*2-1,-(event.clientY-bounds.top)/bounds.height*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.ray.intersectPlane(matPlane,matPoint);}
function hitsCar(event){
if(raycaster.intersectObject(carModel.root,true).length)return true;
// The real-scale car is small in a full-arena view. A small screen-space hit
// margin makes grabbing it practical without adding a permanent label.
projectedCar.set(drive.x,.08,drive.z).project(camera);const bounds=renderer.domElement.getBoundingClientRect();
return projectedCar.z>=-1&&projectedCar.z<=1&&Math.hypot(event.clientX-bounds.left-(projectedCar.x+1)*bounds.width/2,event.clientY-bounds.top-(1-projectedCar.y)*bounds.height/2)<=14;
}
function commitPlacement(x,z,heading=drive.heading,showControls=true){
if(sketch.isCode()){
  if(!canPlace()||!insideArena(x,z)||!Number.isFinite(heading)) return;
  Object.assign(drive,{x,z,heading,progress:null,left:0,right:0,leftDistance:0,rightDistance:0});
  manuallyPlaced=true;
  clearTrail();
  sketch.place({x,z,heading});
  cancelDrag();
  if(showControls) activatePanel('drive');
  updateCar();updateUI();
  return;
}
if(!canPlace()||!placeDrive(drive,calibration,x,z,heading))return;
manuallyPlaced=true;accumulator=0;trailCount=0;trailGeometry.setDrawRange(0,0);cancelDrag();if(showControls)activatePanel('drive');updateCar();updateUI();
}
function wirePlacement(){
const material=new THREE.MeshBasicMaterial({color:'#85e2c5',side:THREE.DoubleSide,depthWrite:false});placementRing=new THREE.Mesh(new THREE.RingGeometry(.175,.19,48),material);placementRing.rotation.x=-Math.PI/2;placementRing.visible=false;scene.add(placementRing);
const canvas=renderer.domElement;
function previewDrag(event){
const point=pointOnMat(event),bounds=canvas.getBoundingClientRect(),x=point?point.x-dragState.offsetX:NaN,z=point?point.z-dragState.offsetZ:NaN;
dragState.valid=insideArena(x,z)&&event.clientX>=bounds.left&&event.clientX<=bounds.right&&event.clientY>=bounds.top&&event.clientY<=bounds.bottom;
dragState.moved ||= Math.hypot(event.clientX-dragState.clientX,event.clientY-dragState.clientY)>3;
if(dragState.valid){dragState.x=x;dragState.z=z;}
placementRing.position.set(dragState.x,.009,dragState.z);placementRing.material.color.set(dragState.valid?'#85e2c5':'#ffad9a');canvas.style.cursor=dragState.valid?'grabbing':'not-allowed';
number('#arenaPlacementHint',dragState.valid?'Release to place · Esc to cancel':'Drop outside the mat to cancel');updateCar();
}
canvas.addEventListener('pointerdown',event=>{
if(event.button!==0||!canPlace()||dragState)return;const point=pointOnMat(event);if(!point||!hitsCar(event))return;
event.preventDefault();event.stopImmediatePropagation();canvas.focus();orbit.enabled=false;
dragState={id:event.pointerId,clientX:event.clientX,clientY:event.clientY,offsetX:point.x-drive.x,offsetZ:point.z-drive.z,x:drive.x,z:drive.z,moved:false,valid:true};canvas.setPointerCapture(event.pointerId);placementRing.visible=true;document.querySelector('#arenaPlacementHint').hidden=false;previewDrag(event);updatePlacementUI();
},{capture:true});
canvas.addEventListener('pointermove',event=>{
if(dragState){if(event.pointerId!==dragState.id)return;event.preventDefault();event.stopImmediatePropagation();previewDrag(event);return;}
if(!canPlace()){canvas.style.cursor='';placementRing.visible=false;return;}pointOnMat(event);const hover=event.buttons===0&&hitsCar(event);canvas.style.cursor=hover?'grab':'';placementRing.visible=hover;placementRing.material.color.set('#85e2c5');placementRing.position.set(drive.x,.009,drive.z);
},{capture:true});
canvas.addEventListener('pointerup',event=>{
if(!dragState||event.pointerId!==dragState.id)return;event.preventDefault();event.stopImmediatePropagation();previewDrag(event);const drop={...dragState};cancelDrag();if(drop.moved&&drop.valid&&canPlace())commitPlacement(drop.x,drop.z);
},{capture:true});
canvas.addEventListener('pointerleave',()=>{if(!dragState){placementRing.visible=false;canvas.style.cursor='';}});
canvas.addEventListener('pointercancel',cancelDrag);canvas.addEventListener('lostpointercapture',()=>{if(dragState)cancelDrag();});
}

function paintMat(){
const ctx=textureCanvas.getContext('2d'),w=textureCanvas.width,h=textureCanvas.height,combined=styleSelect.value==='combined',whiteLine=combined||styleSelect.value.startsWith('white'),dashed=styleSelect.value.endsWith('dashed');
const dextron=styleSelect.value==='dextron';number('#arenaLength',`${course.length.toFixed(1)} m ${dextron?'route':'course'}`);number('#arenaDimensions',dextron?'Illustrative scale':'8 × 5.5 m');document.querySelector('#dextronNote').hidden=!dextron;number('#arenaCountLabel',dextron?'COMPLETED RUNS':'COMPLETED LAPS');number('#arenaExplanationTitle',dextron?'A planned route through the junctions.':'Five sensors do the steering.');number('#arenaExplanationText',dextron?'Dextron arena follows your reference photo. A preset start-to-finish route resolves the circle and branch junctions; the IR indicators show contact with the painted lines. Shape and dimensions are approximate.':'The car samples the line under its IR array and varies the two motor speeds. Across short dashed gaps, it briefly remembers its last steering direction. The combined arena connects all four surfaces in one lap, with zone-aware black/white contrast changes and no restart between sections.');
if(dextron){paintDextronMat(ctx,w,h,course);matTexture.needsUpdate=true;number('#arenaLineSpec','Photo-based / 40 mm simulated line');document.querySelector('#arenaZoneMap').hidden=true;number('#arenaCourseKicker','PHOTO-BASED / DEXTRON ARENA');number('#arenaCourseTitle','Dextron arena');number('#arenaCourseDescription','Circle · junctions · zigzag · dashed straight · curved loop');return;}
const regions=combined?COMBINED_ZONES:[{...surfaceAt(0,0,styleSelect.value),x0:-4,x1:4,z0:-2.75,z1:2.75}];
for(const region of regions){const x=(region.x0/ARENA.width+.5)*w,y=(region.z0/ARENA.height+.5)*h,rw=(region.x1-region.x0)/ARENA.width*w,rh=(region.z1-region.z0)/ARENA.height*h;ctx.save();ctx.beginPath();ctx.rect(x,y,rw,rh);ctx.clip();ctx.fillStyle=region.whiteLine?'#080a0c':'#ffffff';ctx.fillRect(x,y,rw,rh);ctx.translate(w/2,h/2);ctx.scale(w/ARENA.width,h/ARENA.height);ctx.strokeStyle=region.whiteLine?'#ffffff':'#080a0c';ctx.lineWidth=ARENA.lineWidth;ctx.lineCap=region.dashed?'butt':'round';ctx.lineJoin='round';ctx.setLineDash(region.dashed?[ARENA.dash,ARENA.gap]:[]);ctx.beginPath();course.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.z):ctx.moveTo(p.x,p.z));ctx.closePath();ctx.stroke();ctx.restore();}
ctx.strokeStyle=whiteLine?'#253337':'#d5dcdc';ctx.lineWidth=2;ctx.strokeRect(45,45,w-90,h-90);
ctx.fillStyle=whiteLine?'#7c9291':'#7d8b88';ctx.font='600 23px sans-serif';ctx.fillText('LINEMAVERICKS / TECHNICAL CIRCUIT',75,88);ctx.font='18px sans-serif';ctx.fillText('COURSE 01   ·   25 mm LINE   ·   8 × 5.5 m',75,h-67);
const start=course.at(0),x=(start.x/ARENA.width+.5)*w,z=(start.z/ARENA.height+.5)*h;ctx.fillStyle=surfaceAt(start.x,start.z,styleSelect.value).whiteLine?'#85e2c5':'#347562';ctx.font='600 20px sans-serif';ctx.fillText('START →',x-35,z+75);
if(combined){for(const region of COMBINED_ZONES){ctx.fillStyle=region.whiteLine?'#88b8a5':'#477360';ctx.font='600 18px sans-serif';ctx.fillText(`${region.id} / ${region.key.replace('-', ' ').toUpperCase()}`,region.x0<0?75:w/2+75,region.z0<0?145:h-135);}}
matTexture.needsUpdate=true;
number('#arenaLineSpec',combined?'4 connected sections / 25 mm line':dashed?'160 mm dash / 65 mm gap':'25 mm solid line');
document.querySelector('#arenaZoneMap').hidden=!combined;number('#arenaCourseKicker',combined?'CONNECTED ARENA / FOUR SURFACES':'COURSE 01 / TECHNICAL CIRCUIT');number('#arenaCourseTitle',combined?'One connected challenge.':'Follow every turn.');number('#arenaCourseDescription',combined?'Solid ↔ dashed · black ↔ white · one continuous lap':'Hairpins · linked S-bends · fast straight · dash gaps');
}
function boot(){
if(booted)return;booted=true;
renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.appendChild(renderer.domElement);renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label','3D line-following arena: orbit, zoom and watch the car follow its sensor readings');
scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(40,1,.01,80);
orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.minDistance=.7;orbit.maxDistance=25;orbit.maxPolarAngle=Math.PI/2-.06;orbit.minPolarAngle=.02;
lightingRig=addArenaLighting(scene,lightSettings);
const base=new THREE.Mesh(new THREE.BoxGeometry(ARENA.width+.08,.065,ARENA.height+.08),new THREE.MeshStandardMaterial({color:'#293a3d',roughness:.6}));base.position.y=-.034;scene.add(base);
textureCanvas=document.createElement('canvas');textureCanvas.width=2048;textureCanvas.height=1408;matTexture=new THREE.CanvasTexture(textureCanvas);matTexture.colorSpace=THREE.SRGBColorSpace;matTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
const floor=new THREE.Mesh(new THREE.PlaneGeometry(ARENA.width,ARENA.height),new THREE.MeshPhysicalMaterial({map:matTexture,color:'#ffffff',roughness:.3,metalness:0,clearcoat:.9,clearcoatRoughness:.18,reflectivity:.5}));floor.rotation.x=-Math.PI/2;floor.position.y=.001;floor.receiveShadow=true;scene.add(floor);
holder=new THREE.Group();scene.add(holder);carModel.root.scale.setScalar(.001);carModel.root.position.set(0,-carModel.wheelContactY*.001,-.094);holder.add(carModel.root);
for(let i=0;i<5;i++){const spot=new THREE.Mesh(new THREE.CircleGeometry(.006,16),new THREE.MeshBasicMaterial({color:'#69cbb1',transparent:true,opacity:.65,depthWrite:false}));spot.rotation.x=-Math.PI/2;spot.position.set((i-2)*ARENA.sensorPitch,.003,-ARENA.sensorAhead);holder.add(spot);sensorSpots.push(spot);}
const screenCanvas=document.createElement('canvas');screenCanvas.width=512;screenCanvas.height=256;screenContext=screenCanvas.getContext('2d');screenTexture=new THREE.CanvasTexture(screenCanvas);screenTexture.colorSpace=THREE.SRGBColorSpace;carModel.screenMesh.material.map=screenTexture;
trailGeometry=new THREE.BufferGeometry();trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailData,3));trailGeometry.setDrawRange(0,0);trailLine=new THREE.Line(trailGeometry,new THREE.LineBasicMaterial({color:'#32bfa0',transparent:true,opacity:.65}));trailLine.frustumCulled=false;trailLine.visible=false;scene.add(trailLine);
wirePlacement();renderer.domElement.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();toggleRun();}if(e.key.toLowerCase()==='r')reset();});
new ResizeObserver(resize).observe(host);paintMat();resize();updateCar();updateUI();
}
function resize(){if(!booted||!active)return;const {width,height}=host.getBoundingClientRect();if(width<=0||height<=0)return;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();if(view!=='follow')fitView();}
function fitView(){
const dir=view==='top'?new THREE.Vector3(0,1,.0001):new THREE.Vector3(.55,.82,.7).normalize();orbit.target.set(0,0,0);let distance=6;
for(let i=0;i<60;i++){camera.position.copy(dir).multiplyScalar(distance);camera.lookAt(orbit.target);camera.updateMatrixWorld();let fits=true;for(const x of [-ARENA.width/2,ARENA.width/2])for(const z of [-ARENA.height/2,ARENA.height/2]){const projected=new THREE.Vector3(x,0,z).project(camera);if(Math.abs(projected.x)>.9||Math.abs(projected.y)>.86)fits=false;}if(fits)break;distance*=1.055;}
orbit.update();
}
function setView(next){cancelDrag();view=next;page.dataset.view=view;orbit.enabled=view!=='follow';orbit.enableRotate=view!=='top';for(const button of document.querySelectorAll('[data-arena-view]'))button.classList.toggle('active',button.dataset.arenaView===view);if(view==='follow')followCamera(1,true);else fitView();updatePlacementUI();}
function followCamera(dt,snap=false){const c=Math.cos(drive.heading),s=Math.sin(drive.heading);desiredTarget.set(drive.x+c*.12,.055,drive.z+s*.12);desiredPosition.set(drive.x-c*1.3-s*.85,1.45,drive.z-s*1.3+c*.85);const t=snap?1:1-Math.exp(-5*dt);camera.position.lerp(desiredPosition,t);orbit.target.lerp(desiredTarget,t);camera.lookAt(orbit.target);}
function led(led,on){led.material.color.set(on?led.color:'#201b1b');led.glow.visible=on;}
function sensorOn(sensor){return sensor.detected??sensor.value>.35;}
function updateCar(){
holder.position.set(drive.x,.007,drive.z);holder.rotation.y=-drive.heading-Math.PI/2;carModel.leftWheel.rotation.x=-drive.leftDistance/ARENA.wheelRadius;carModel.rightWheel.rotation.x=-drive.rightDistance/ARENA.wheelRadius;carModel.rocker.rotation.x=powered?-.14:.14;
if(dragState)holder.position.set(dragState.x,.007,dragState.z);
led(carModel.greenLED,powered);carModel.redLEDs.forEach((item,i)=>led(item,powered&&sensorOn(drive.sensors[i])));sensorSpots.forEach((spot,i)=>{spot.visible=powered;spot.material.color.set(sensorOn(drive.sensors[i])?'#ff3d30':'#56bca4');});
const bits=drive.sensors.map(s=>powered&&sensorOn(s)?'1':'0').join(''),status=!powered?'OFF':calibration.phase==='spinning'?`CAL ${Math.round(calibration.angle*180/Math.PI)}°`:drive.finished?'FINISHED':running?drive.state:'PAUSED',key=`${bits}/${status}`;
if(key!==lastOLED){lastOLED=key;screenContext.fillStyle='#020609';screenContext.fillRect(0,0,512,256);if(powered){screenContext.fillStyle='#f6dd46';screenContext.font='bold 36px monospace';screenContext.fillText(status.toUpperCase(),24,52);screenContext.fillStyle='#41bdf6';screenContext.font='23px monospace';screenContext.fillText(sketch.isCode()?'SIMULATOR STATUS':calibration.phase==='spinning'?'AUTO-CALIBRATION':'ARENA / LINE TRACKING',24,105);drive.sensors.forEach((sensor,i)=>{screenContext.fillStyle=sensorOn(sensor)?'#ff3b30':'#143244';screenContext.fillRect(28+i*89,148,60,44);screenContext.fillStyle='#41bdf6';screenContext.font='18px monospace';screenContext.fillText(`S${i}`,45+i*89,218);});}screenTexture.needsUpdate=true;}
}
function updateUI(){
const front=drive.sensors[2],surface=surfaceAt(front.x,front.z,styleSelect.value);number('#arenaSection',styleSelect.value==='combined'?`Section ${surface.id} · ${surface.label}`:styleSelect.value==='dextron'?`Dextron · ${surface.label}`:surface.label);for(const item of document.querySelectorAll('[data-arena-zone]'))item.classList.toggle('current',Number(item.dataset.arenaZone)===surface.id);
const codeMode=sketch.isCode();
number('#arenaLaps',codeMode?'—':drive.laps);
number('#arenaCountLabel',codeMode?'LAPS · NOT SCORED':course.routeAssisted?'COMPLETED RUNS':'COMPLETED LAPS');const minutes=Math.floor(drive.time/60),seconds=(drive.time%60).toFixed(1).padStart(4,'0');number('#arenaTime',`${minutes}:${seconds}`);number('#arenaProgress',drive.progress===null?'Off route':`${Math.floor(drive.progress*100)}%`);document.querySelector('#arenaProgressFill').style.width=`${drive.progress*100}%`;number('#arenaLeft',`${(running?drive.left:0).toFixed(2)} m/s`);number('#arenaRight',`${(running?drive.right:0).toFixed(2)} m/s`);number('#arenaPower',powered?'Power on':'Power off');
for(let i=0;i<5;i++){const on=powered&&sensorOn(drive.sensors[i]),element=document.querySelector(`#arenaS${i}`);element.classList.toggle('active',on);element.setAttribute('aria-label',`S${i} ${codeMode?(on?'dark comparator active':'dark comparator inactive'):on?'line detected':'off line'}`);}
document.querySelector('#builtinCalibrationPanel').hidden=codeMode;
document.querySelector('#sketchCalibrationNotice').hidden=!codeMode;
document.querySelector('#arenaSpeed').disabled=codeMode;
document.querySelector('#sketchUseMode').hidden=codeMode;
if(codeMode){
  const {state,busy}=sketchStatus;
  const badge=document.querySelector('#arenaStatus');
  const labels={editing:'Arduino sketch',ready:'Sketch validated',starting:'Starting sketch',pausing:'Pausing sketch',paused:'Sketch paused',stopped:'Sketch stopped',boundary:'Arena boundary reached',error:'Sketch error','running-setup':'Running setup()','running-loop':'Running loop()'};
  lastStatus='';
  badge.textContent=labels[state];
  badge.dataset.state=state==='error'||state==='boundary'?'lost':busy?'running':'idle';
  runButton.textContent=state==='paused'?'Resume sketch ▶':running?'Pause sketch Ⅱ':'Run sketch ▶';
  runButton.disabled=['starting','pausing'].includes(state);
  document.querySelector('#arenaCalHUD').hidden=true;
  for(const input of lightInputs) input.disabled=false;
  number('#arenaLightNotice','Lighting changes affect the readings during the run.');
  number('#arenaLive',state==='boundary'?'The car reached the arena boundary. Move it inside the arena and restart the sketch.':'The Arduino sketch controls the motors. Use the Code tab for diagnostics and sensor readings.');
  number('#arenaExplanationTitle','Arduino sketch controls the car.');
  number('#arenaExplanationText','Course progress estimates the nearest main route position. The sketch handles steering, line polarity and any calibration.');
  updatePlacementUI();
  return;
}
runButton.disabled=false;
const spinning=calibration.phase==='spinning',angle=Math.round(calibration.angle*180/Math.PI),failed=calibration.phase==='failed',stale=calibration.phase==='stale';
const status=spinning?(running?`Calibrating ${angle}°`:'Calibration paused'):failed?'Calibration failed':stale||manuallyPlaced&&!calibration.ready?'Calibration needed':drive.finished?'Finished':drive.lost?'Line lost':running?drive.state:powered?'Paused':'Ready',badge=document.querySelector('#arenaStatus');if(status!==lastStatus){lastStatus=status;badge.textContent=status;badge.dataset.state=failed||drive.lost?'lost':running?(spinning?'gap':'running'):'idle';}
runButton.textContent=running?(spinning?'Pause calibration Ⅱ':'Pause Ⅱ'):drive.finished?'Run again ▶':drive.lost?'Restart run ▶':spinning?'Resume calibration ▶':failed?'Retry calibration ▶':!calibration.ready?(powered?'Calibrate & resume ▶':'Calibrate & start ▶'):'Resume ▶';
number('#arenaLive',spinning?(runAfterCalibration?'Spinning in place to measure each sensor’s dark/light range. Driving begins after all five ranges pass.':'Spinning at the chosen position. The car will stay paused after calibration; Resume begins driving.'):failed||stale||manuallyPlaced&&!calibration.ready?calibration.reason:drive.finished?'Dextron route complete. Run again returns the car to the start.':drive.lost?'Line lost. Reset or restart to return to the start.':!powered?'Start powers the car, completes a 360° calibration, then begins tracking.':!running?'Paused. The car stays powered; resume to continue.':course.routeAssisted?'Following a preset Dextron route through the junctions.':drive.state==='Following'?'Tracking with five calibrated IR readings and differential steering.':drive.state==='Gap memory'?'Crossing a dash gap using the last steering direction.':'Searching for the line ahead.');
const state=document.querySelector('#arenaCalibrationState');state.dataset.phase=calibration.phase;state.textContent=spinning?(running?'Calibrating…':'Calibration paused'):failed?'Insufficient contrast':stale?'Lighting changed':calibration.ready?'Five sensors calibrated':'Calibration needed';
number('#arenaCalibrationAngle',`${angle}° / 360°`);number('#arenaCalibrationMessage',calibration.reason);document.querySelector('#arenaCalibrationFill').style.width=`${angle/360*100}%`;
for(let i=0;i<5;i++){const row=document.querySelector(`#arenaCalRow${i}`),channel=calibration.channels[i],values={raw:powered?drive.sensors[i].raw:null,min:channel.min,max:channel.max,threshold:channel.threshold};for(const [key,value] of Object.entries(values))row.querySelector(`[data-cal="${key}"]`).textContent=value!==null&&Number.isFinite(value)?Math.round(value):'—';row.classList.toggle('valid',calibration.ready&&channel.valid);row.classList.toggle('invalid',failed&&!channel.valid);}
document.querySelector('#arenaCalHUD').hidden=!spinning;number('#arenaCalHUDText',`${running?'Calibrating':'Paused'} ${angle}° / 360°`);document.querySelector('#arenaCalHUDBar').style.width=`${angle/360*100}%`;
for(const input of lightInputs)input.disabled=spinning&&running;document.querySelector('#arenaRecalibrate').disabled=spinning&&running;
number('#arenaLightNotice',spinning&&running?'Pause calibration to change the lighting.':stale?'Lighting changed. A fresh calibration must pass before driving.':'Lighting changes require a new calibration spin.');
updatePlacementUI();
}
function reset(){if(sketch.isCode())sketch.stop('editing');running=false;powered=false;manuallyPlaced=false;cancelDrag();calibration.reset();course=styleSelect.value==='dextron'?courses.dextron:courses.standard;drive.course=course;drive.surfaceStyle=styleSelect.value;drive.reset();prepareCalibrationPose(drive);accumulator=0;trailCount=0;if(booted){clearTrail();updateCar();updateUI();if(view==='follow')followCamera(1,true);}}
function beginCalibration(startRun=true){cancelDrag();runAfterCalibration=startRun;powered=true;running=true;accumulator=0;calibration.begin(drive,lightingRevision);activatePanel('calibration');}
function toggleRun(){cancelDrag();if(sketch.isCode()){activatePanel('code');sketch.toggle();return;}if(running)running=false;else{if(drive.lost||drive.finished)reset();powered=true;if(calibration.phase==='spinning'||calibration.ready)running=true;else beginCalibration();}updateCar();updateUI();}
function open(){active=true;document.querySelector('#builderPage').hidden=true;page.hidden=false;document.querySelector('#openArena').classList.add('active');document.querySelector('#showBuild').classList.remove('active');headerTitle.textContent='Your car, on the competition course.';headerNote.innerHTML='Five sensors · two motors · one complex circuit<br>Offline movement simulation';boot();resize();renderer.domElement.focus();}
function close(){if(!active)return;cancelDrag();if(sketch.isCode())sketch.pause();active=false;running=false;updateCar();updateUI();page.hidden=true;document.querySelector('#builderPage').hidden=false;document.querySelector('#openArena').classList.remove('active');document.querySelector('#showBuild').classList.add('active');headerTitle.textContent=originalTitle;headerNote.innerHTML=originalNote;}
function update(dt){
if(!booted||!active)return;
if(sketch.isCode()) sketch.frame(dt,Number(document.querySelector('#arenaTimeScale').value));
else if(running&&calibration.phase==='spinning'){if(calibration.advance(drive,Math.min(dt,.05))){accumulator=0;if(!calibration.ready)running=false;else{drive.filteredError=0;drive.previousError=0;drive.lastTurn=0;drive.missing=0;running=runAfterCalibration;}}}
else if(running&&calibration.ready){accumulator+=Math.min(dt,.08)*Number(document.querySelector('#arenaTimeScale').value);let steps=0;while(accumulator>=.005&&steps++<100){drive.step(.005);accumulator-=.005;if(drive.lost||drive.finished){running=false;break;}}
addTrailPoint();}
updateCar();if(view==='follow')followCamera(dt);else orbit.update();uiClock+=dt;if(uiClock>.1){uiClock=0;updateUI();}renderer.render(scene,camera);
}
function clearTrail(){
  trailCount=0;
  trailGeometry?.setDrawRange(0,0);
}
function addTrailPoint(){
  if(trailCount===0||Math.hypot(drive.x-trailData[(trailCount-1)*3],drive.z-trailData[(trailCount-1)*3+2])>.025){if(trailCount>=4000){trailData.copyWithin(0,3);trailCount=3999;}trailData.set([drive.x,.006,drive.z],trailCount*3);trailCount++;trailGeometry.attributes.position.needsUpdate=true;trailGeometry.setDrawRange(0,trailCount);}
}

let sketchStatus={state:'editing',busy:false};
let appliedSnapshot=null;
const panels=setupArenaPanels(page);
const sketch=createSketchPanel(page,{
  revealEditor:panels.showEditor,
  scenery:()=>({style:styleSelect.value,lights:lightSettings,pose:{x:drive.x,z:drive.z,heading:drive.heading}}),
  mode:codeMode=>{
    appliedSnapshot=null;
    lastOLED='';
    reset();
    if(booted) paintMat();
    updateUI();
    if(codeMode) {
      activatePanel('code');
      if (!matchMedia('(max-width: 960px)').matches) panels.showEditor();
    }
  },
  exampleArena:style=>{
    styleSelect.value=style;
    styleSelect.dispatchEvent(new Event('change'));
  },
  newRun:()=>{
    clearTrail();
    appliedSnapshot=null;
  },
  state:status=>{
    sketchStatus=status;
    if(!sketch.isCode()||!booted) return;
    running=status.busy;
    powered=['starting','running-setup','running-loop','pausing','paused'].includes(status.state);
    const fresh=status.latest&&status.latest!==appliedSnapshot;
    if(fresh){
      appliedSnapshot=status.latest;
      const {x,z,heading,left,right,leftDistance,rightDistance,time,progress,sensors}=appliedSnapshot;
      Object.assign(drive,{x,z,heading,left,right,leftDistance,rightDistance,time,progress,sensors,laps:0,finished:false,lost:false});
      if(running&&time>0) addTrailPoint();
    }
    if(!status.busy) { drive.left=0; drive.right=0; }
    drive.state=status.state==='running-setup'?'Setup':'Sketch';
    updateCar();updateUI();
  }
});

document.querySelector('#openArena').addEventListener('click',open);document.querySelector('#showBuild').addEventListener('click',close);
runButton.addEventListener('click',toggleRun);document.querySelector('#arenaReset').addEventListener('click',reset);
document.querySelector('#arenaHeading').addEventListener('input',event=>commitPlacement(drive.x,drive.z,Number(event.target.value)*Math.PI/180,false));
document.querySelector('#arenaCalibrateHere').addEventListener('click',()=>{if(!sketch.isCode()&&canPlace()){beginCalibration(false);updateCar();updateUI();}});
page.addEventListener('keydown',event=>{if(event.key==='Escape'&&dragState){event.preventDefault();cancelDrag();}});
styleSelect.addEventListener('change',()=>{reset();if(booted)paintMat();});
document.querySelector('#arenaSpeed').addEventListener('input',e=>{drive.cruise=Number(e.target.value);number('#arenaSpeedValue',`${drive.cruise.toFixed(2)} m/s`);});
document.querySelector('#arenaTrail').addEventListener('change',e=>{if(booted)trailLine.visible=e.target.checked;});
document.querySelectorAll('[data-arena-panel-tab]').forEach(button=>button.addEventListener('click',()=>{
  activatePanel(button.dataset.arenaPanelTab);
  if(button.dataset.arenaPanelTab==='code') panels.showEditor();
}));
document.querySelector('#arenaLightTarget').addEventListener('change',syncLightControls);
document.querySelector('#arenaLightPreset').addEventListener('change',e=>{if(e.target.value!=='custom')changeLight('color',e.target.value);});
document.querySelector('#arenaLightColor').addEventListener('input',e=>changeLight('color',e.target.value));
document.querySelector('#arenaLightIntensity').addEventListener('input',e=>changeLight('intensity',Number(e.target.value)/100));
document.querySelector('#arenaAmbientIR').addEventListener('input',e=>changeLight('ir',Number(e.target.value)/100));
document.querySelector('#arenaShowFixtures').addEventListener('change',e=>{if(lightingRig)lightingRig.fixtures.visible=e.target.checked;});
document.querySelector('#arenaRecalibrate').addEventListener('click',()=>{if(!sketch.isCode()){reset();beginCalibration();updateCar();updateUI();}});
syncLightControls();
document.querySelectorAll('[data-arena-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.arenaView)));
document.querySelector('#dextronReferenceImage').src=dextronReference;
document.querySelector('#openDextronReference').addEventListener('click',()=>document.querySelector('#dextronReferenceDialog').showModal());document.querySelector('#closeDextronReference').addEventListener('click',()=>document.querySelector('#dextronReferenceDialog').close());
return {get active(){return active;},update};
}
