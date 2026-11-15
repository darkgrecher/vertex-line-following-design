import {SketchRuntime} from './runtime.js';
import {validate} from './validate.js';

let runtime=null,runId=0,revision=0,sequence=0;
function send(request,type,data={}) {
  self.postMessage({type,requestId:request.requestId,runId,revision,sequence:++sequence,...data});
}
function snapshot(request,result) {
  send(request,'snapshot',{snapshot:runtime.snapshot(),serial:runtime.board.drainSerial(),
    bluetooth:runtime.board.bluetooth.drain(),result});
}
self.onmessage=({data:message})=>{
  if(!message||!Number.isSafeInteger(message.runId)||!Number.isSafeInteger(message.requestId)) return;
  try {
    if(message.type==='validate') {
      validate(message.source,message.profile);
      send(message,'validated',{sourceRevision:message.sourceRevision});
      return;
    }
    if(message.type==='start') {
      if(runtime) throw new Error('Restart requires a new sketch session.');
      runId=message.runId;
      revision=message.sourceRevision;
      runtime=new SketchRuntime(message);
      snapshot(message);
      return;
    }
    if(!runtime||runId!==message.runId) throw new Error('Sketch session is unavailable.');
    switch(message.type) {
      case 'tick':
        if(!Number.isInteger(message.steps)||message.steps<1||message.steps>100) throw new Error('Invalid time step.');
        runtime.tick(message.steps);
        break;
      case 'pause': runtime.pause(); break;
      case 'resume': runtime.resume(); break;
      case 'pose':
        if(runtime.running) throw new Error('Pause the sketch before moving the car.');
        runtime.setPose(message.pose);
        break;
      case 'lights': runtime.setLighting(message.lights); break;
      case 'button': runtime.setButton(message.index,message.pressed); break;
      case 'bluetooth-connect': snapshot(message,runtime.setBluetoothConnection(message.connected)); return;
      case 'bluetooth-send': snapshot(message,runtime.sendBluetooth(message.text)); return;
      case 'watches':
        if(!Array.isArray(message.names)||message.names.length>20||!message.names.every(n=>typeof n==='string'&&n.length<=80)) throw new Error('Enter up to 20 short global variable names.');
        runtime.watches=message.names.slice();
        break;
      case 'replay':
        send(message,'replay',{data:{initial:runtime.initial,events:runtime.events,dropped:runtime.eventsDropped,durationMs:runtime.board.now}});
        return;
      default: throw new Error('Unknown sketch request.');
    }
    snapshot(message);
  } catch(error) {
    if(message.type==='tick'&&runtime) runtime.stop('error');
    send(message,'diagnostic',{diagnostic:{severity:'Error',line:error.line,column:error.column,message:error.message},
      snapshot:message.type==='tick'?runtime?.snapshot():undefined});
  }
};
