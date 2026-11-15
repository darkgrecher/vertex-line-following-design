import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';

export function addArenaLighting(scene,settings){
RectAreaLightUniformsLib.init();
scene.add(new THREE.HemisphereLight(0xdde7ed,0x6f8090,.18));
const shadowLight=new THREE.DirectionalLight(0xffffff,.35);shadowLight.position.set(2,7,3);shadowLight.castShadow=true;shadowLight.shadow.mapSize.set(2048,2048);Object.assign(shadowLight.shadow.camera,{left:-4.5,right:4.5,top:3.5,bottom:-3.5,near:.1,far:18});shadowLight.shadow.normalBias=.002;shadowLight.shadow.bias=-.00008;scene.add(shadowLight);
const fixtures=new THREE.Group();fixtures.visible=false;scene.add(fixtures);
const banks=settings.map(setting=>{
const lamp=new THREE.RectAreaLight(setting.color,setting.intensity*20,1.55,.55);lamp.position.set(setting.x,3.4,setting.z);lamp.lookAt(setting.x,0,setting.z);scene.add(lamp);
const panel=new THREE.Mesh(new THREE.PlaneGeometry(1.55,.55),new THREE.MeshBasicMaterial({color:setting.color,side:THREE.DoubleSide,toneMapped:false}));panel.rotation.x=-Math.PI/2;panel.position.copy(lamp.position);fixtures.add(panel);
return {lamp,panel};
});
return {fixtures,apply(){settings.forEach((setting,i)=>{banks[i].lamp.color.set(setting.color);banks[i].lamp.intensity=setting.intensity*20;banks[i].panel.material.color.set(setting.color).multiplyScalar(setting.intensity>0?Math.min(2,.5+setting.intensity/2):.06);});}};
}
