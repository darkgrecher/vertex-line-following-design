// User-specified numbers are ESP32 GPIOs, not physical header positions.
const net=(id,group,from,to,fromLabel,toLabel,color,extra={})=>({id,group,from,to,fromLabel,toLabel,color,...extra});
export const connections=[
net('ir0','ir','IR:S0','ESP:G25','Sensor 0 · leftmost','GPIO25 / G25','#ff9b59',{check:true,route:'sensor',sensor:0}),
net('ir1','ir','IR:S1','ESP:G26','Sensor 1','GPIO26 / G26','#e9cd59',{check:true,route:'sensor',sensor:1}),
net('ir2','ir','IR:S2','ESP:G27','Sensor 2 · centre','GPIO27 / G27','#5ed9a5',{check:true,route:'sensor',sensor:2}),
net('ir3','ir','IR:S3','ESP:G14','Sensor 3','GPIO14 / G14','#61baf0',{check:true,route:'sensor',sensor:3}),
net('ir4','ir','IR:S4','ESP:G12','Sensor 4 · rightmost','GPIO12 / G12','#b995f5',{check:true,route:'sensor',sensor:4}),
net('ir-vcc','ir','REG:OUT','IR:VCC','7805 OUT · cannot reach 5 V','IR VCC · requires 5 V','#fa7185',{route:'sensor-power',supplyCheck:true,role:'Unmet 5 V requirement with this battery'}),
net('ir-gnd','ir','IR:GND','ESP:GND_L','IR GND','ESP32 GND','#aebcc7',{route:'sensor'}),
net('a-pwm','motor','ESP:G2','DRV:PWMA','GPIO2 / G2','Motor A · PWMA','#f18c70',{role:'Left motor speed'}),
net('a-in1','motor','ESP:G4','DRV:AIN1','GPIO4 / G4','Motor A · AIN1','#e8ad64',{role:'Left direction 1'}),
net('a-in2','motor','ESP:G16','DRV:AIN2','GPIO16 / G16','Motor A · AIN2','#efcf7c',{role:'Left direction 2'}),
net('b-pwm','motor','ESP:G19','DRV:PWMB','GPIO19 / G19','Motor B · PWMB','#50d1cb',{role:'Right motor speed'}),
net('b-in1','motor','ESP:G18','DRV:BIN1','GPIO18 / G18','Motor B · BIN1','#55aaf0',{role:'Right direction 1'}),
net('b-in2','motor','ESP:G5','DRV:BIN2','GPIO5 / G5','Motor B · BIN2','#8294e8',{role:'Right direction 2'}),
net('standby','motor','ESP:G17','DRV:STBY','GPIO17 / G17','TB6612 · STBY','#bad787',{role:'Driver standby'}),
net('drv-vcc','motor','ESP:3V3','DRV:VCC','ESP32 3V3','TB6612 logic VCC','#ff9c69'),
net('drv-gnd','motor','ESP:GND_R2','DRV:GND','ESP32 GND','TB6612 GND','#aebcc7'),
net('a-out1','motor','DRV:AO1','MOTOR_A:1','TB6612 AO1','Left motor · terminal 1','#e4ab59',{route:'motor-output',side:-1}),
net('a-out2','motor','DRV:AO2','MOTOR_A:2','TB6612 AO2','Left motor · terminal 2','#e87169',{route:'motor-output',side:-1}),
net('b-out1','motor','DRV:BO1','MOTOR_B:1','TB6612 BO1','Right motor · terminal 1','#55c8cc',{route:'motor-output',side:1}),
net('b-out2','motor','DRV:BO2','MOTOR_B:2','TB6612 BO2','Right motor · terminal 2','#8997ee',{route:'motor-output',side:1}),
net('oled-gnd','oled','ESP:GND_R1','OLED:GND','ESP32 GND','OLED GND','#aebcc7',{route:'oled'}),
net('oled-vcc','oled','ESP:3V3','OLED:VCC','ESP32 3V3','OLED VCC · 3.3 V','#ff9c69',{route:'oled'}),
net('oled-scl','oled','ESP:G22','OLED:SCL','GPIO22 / G22','OLED SCL','#56c4ee',{route:'oled'}),
net('oled-sda','oled','ESP:G21','OLED:SDA','GPIO21 / G21','OLED SDA','#85dbb4',{route:'oled'}),
net('battery-switch','power','BAT:+','SW:IN','Battery + · 3.7–4.2 V','Switch IN','#ed645b',{route:'battery-switch'}),
net('switch-regulator','power','SW:OUT','REG:IN','Switch OUT · raw battery voltage','7805 IN','#ed645b',{route:'switched-supply',role:'7805 cannot regulate 5 V from this pack'}),
net('switch-motor','power','SW:OUT','DRV:VM','Switch OUT · raw battery voltage','TB6612 VM · motor supply','#f5b965',{route:'switched-supply',supplyCheck:true,role:'Below the datasheet’s 4.5 V minimum for PWM operation'}),
net('esp-pack-feed','power','SW:OUT','ESP:5V','Switch OUT · raw battery voltage','ESP32 5V/VIN header','#f5b965',{route:'esp-pack-feed',supplyCheck:true,role:'4.2 V operation reported by you; full-discharge operation unverified'}),
net('battery-reg-ground','power','BAT:-','REG:GND','Battery −','7805 GND','#81939a',{route:'battery-ground'}),
net('battery-driver-ground','power','BAT:-','DRV:GND1','Battery −','TB6612 power GND','#81939a',{route:'battery-ground'}),
net('common-ground','power','REG:GND','ESP:GND_L','7805 GND / battery −','ESP32 GND','#aebcc7'),
net('cal1-pullup','buttons','ESP:3V3','PU_L:VCC','ESP32 3V3','Left 10 kΩ resistor · supply end','#ff9c69',{route:'button-pullup'}),
net('cal1-bias','buttons','PU_L:SIGNAL','BTN_L:SIGNAL','Left 10 kΩ resistor · signal end','Left button · signal node','#f3ca69',{route:'button-bias'}),
net('cal1-signal','buttons','BTN_L:SIGNAL','ESP:G32','Left calibration button · signal','GPIO32 / G32','#f3ca69',{route:'button-signal',role:'Released HIGH · pressed LOW'}),
net('cal1-ground','buttons','BTN_L:GND','ESP:GND_R2','Left button · opposite contact','ESP32 GND','#aebcc7',{route:'button-ground'}),
net('cal2-pullup','buttons','ESP:3V3','PU_R:VCC','ESP32 3V3','Right 10 kΩ resistor · supply end','#ff9c69',{route:'button-pullup'}),
net('cal2-bias','buttons','PU_R:SIGNAL','BTN_R:SIGNAL','Right 10 kΩ resistor · signal end','Right button · signal node','#bb9af1',{route:'button-bias'}),
net('cal2-signal','buttons','BTN_R:SIGNAL','ESP:G33','Right calibration button · signal','GPIO33 / G33','#bb9af1',{route:'button-signal',role:'Released HIGH · pressed LOW'}),
net('cal2-ground','buttons','BTN_R:GND','ESP:GND_R2','Right button · opposite contact','ESP32 GND','#aebcc7',{route:'button-ground'})
];
export const driverControlPins=['PWMA','AIN2','AIN1','STBY','BIN1','BIN2','PWMB','GND'];
export const driverOutputPins=['VM','VCC','AO1','AO2','BO2','BO1','GND1','GND2'];
export function wiringGuide(){
const names={buttons:'Future calibration buttons · active LOW',power:'Battery and on/off switch',ir:'IR sensor array · requires 5 V',motor:'TB6612 and motors',oled:'OLED display · I2C'};
return `<p class="connection-intro">Numbers below are <strong>ESP32 GPIO numbers</strong>. Left and right are viewed from above, with FRONT at the top.</p><div class="connection-check"><strong>Confirmed battery: two 3.7 V cells in parallel</strong><p>The pack is 3.7 V nominal and 4.2 V fully charged. Battery + goes through the on/off switch; battery − joins the shared ground. The switch output is raw battery voltage.</p><p>The 7805 is retained as fitted, but it cannot produce 5 V from this pack. The array’s 5 V requirement remains unmet at its output. No boost converter has been added.</p><p>The direct ESP32 5V/VIN feed reflects your reported 4.2 V operation; reliable operation as the pack discharges is unverified. Raw battery VM is below Toshiba’s specified 4.5 V minimum for PWM operation. The solid wires illustrate their routing; these voltage limitations remain unresolved.</p></div>${Object.entries(names).map(([group,title])=>`<section class="connection-section"><h3>${title}</h3><table class="connection-table"><thead><tr><th>From</th><th>To</th></tr></thead><tbody>${connections.filter(n=>n.group===group).map(n=>`<tr data-net="${n.id}"><td><span class="wire-dot" style="background:${n.color}"></span>${n.fromLabel}</td><td>${n.toLabel}${n.check?'<small>Verify 3.3 V-compatible signal outputs</small>':n.role?`<small>${n.role}</small>`:''}</td></tr>`).join('')}</tbody></table></section>`).join('')}<div class="connection-pending"><strong>Calibration button setup</strong><p>CAL1 uses GPIO32 and CAL2 uses GPIO33, reserved for future calibration. Each has a separate 10 kΩ pull-up to ESP32 3V3. Configure both as INPUT: released reads HIGH and pressed reads LOW. Add software debounce (for example 20–50 ms) when programming the calibration actions. The four-leg button model uses one contact group for signal and the opposite group for GND; verify the real contact pairs before wiring.</p></div><div class="connection-pending"><strong>5 V supply still required</strong><p>A suitable 3.7 V-to-5 V boost supply is needed for the 5 V rail. Select it for the combined load, including motor starting/stall current if it also feeds VM, and check the motors’ voltage rating. A 7805 is not a boost converter.</p><p>The five IR signal levels also need verification before direct ESP32 connection. Sensor and driver carrier pad positions are illustrative; follow the printed signal names on your boards. Motor polarity and switch lug positions are illustrative. Use only one ESP32 power source at a time.</p></div>`;
}
