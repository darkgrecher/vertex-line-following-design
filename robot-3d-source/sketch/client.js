let nextRunId=0;

export class SketchClient {
  constructor() {
    this.runId=++nextRunId;
    this.pending=new Map();
    this.requestId=0;
    const url=URL.createObjectURL(new Blob([SKETCH_WORKER_SOURCE],{type:'text/javascript'}));
    try { this.worker=new Worker(url); }
    finally { URL.revokeObjectURL(url); }
    this.worker.onmessage=({data})=>{
      const pending=this.pending.get(data?.requestId);
      if(!pending) return;
      this.pending.delete(data.requestId);
      clearTimeout(pending.timeout);
      if(data.type==='diagnostic') {
        pending.reject(Object.assign(new Error(data.diagnostic.message),data.diagnostic,{snapshot:data.snapshot}));
      } else if(data.runId!==this.runId&&data.type!=='validated') pending.reject(new Error('Unexpected sketch session response.'));
      else pending.resolve(data);
    };
    this.worker.onerror=event=>this.close(event.message||'The browser could not run the sketch worker.');
    this.worker.onmessageerror=()=>this.close('The sketch worker sent an unreadable response.');
  }
  request(type,data={}) {
    if(this.closed) return Promise.reject(new Error(this.closed));
    if(this.pending.size>=32) return Promise.reject(new Error('Too many pending sketch operations.'));
    const requestId=++this.requestId;
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{
        this.close('The sketch worker did not respond. Restart the sketch to try again.');
      },5000);
      this.pending.set(requestId,{resolve,reject,timeout});
      try { this.worker.postMessage({type,requestId,runId:this.runId,...data}); }
      catch(error) { this.close(error.message); }
    });
  }
  close(message='Sketch session ended.') {
    if(this.closed) return;
    this.closed=message;
    this.worker.terminate();
    for(const {reject,timeout} of this.pending.values()) {
      clearTimeout(timeout);
      reject(new Error(message));
    }
    this.pending.clear();
  }
}
