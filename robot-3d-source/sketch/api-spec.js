const signature = (type,arity,profile) => ({type,arity,profile});
export const INPUT=0x01, OUTPUT=0x03, INPUT_PULLUP=0x05;
export const CONSTANTS = new Map(Object.entries({LOW:0,HIGH:1,INPUT,OUTPUT,INPUT_PULLUP,DEC:10,HEX:16,OCT:8,BIN:2}));
export const API = new Map(Object.entries({
  pinMode:signature('void',2), digitalWrite:signature('void',2), digitalRead:signature('i32',1),
  analogRead:signature('u16',1), analogReadResolution:signature('void',1),
  analogWrite:signature('void',2,'3.x'),
  ledcSetup:signature('f64',3,'2.x'), ledcAttachPin:signature('void',2,'2.x'),
  ledcAttach:signature('bool',3,'3.x'), ledcWrite:signature('void',2),
  millis:signature('ulong',0), micros:signature('ulong',0),
  delay:signature('void',1), delayMicroseconds:signature('void',1),
  min:signature(null,2), max:signature(null,2), abs:signature(null,1),
  constrain:signature(null,3), map:signature('long',5),
  'Serial.begin':signature('void',1), 'Serial.print':signature('u32',[1,2]),
  'Serial.println':signature('u32',[0,1,2]), 'Serial.write':signature('u32',1)
}));

export const BLUETOOTH_API = new Map(Object.entries({
  begin:signature('bool',[0,1,2,3]), end:signature('void',0),
  available:signature('i32',0), peek:signature('i32',0), read:signature('i32',0),
  hasClient:signature('bool',0), connected:signature('bool',[0,1]),
  disconnect:signature('bool',0), readStringUntil:signature('text',1), setTimeout:signature('void',1),
  print:signature('u32',[1,2]), println:signature('u32',[0,1,2]), write:signature('u32',1)
}));
