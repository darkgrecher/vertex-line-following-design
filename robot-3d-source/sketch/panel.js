import {SketchClient} from './client.js';
import motor from './motor-test.ino';
import sensors from './sensor-logger.ino';
import digital from './digital-follower.ino';
import fixed from './fixed-threshold.ino';
import spin from './spin-calibration.ino';
import buttons from './button-calibration.ino';

const examples = {
  motor:{source:motor,sensor:'digital',style:'black-solid'},
  sensors:{source:sensors,sensor:'analog',style:'black-solid'},
  digital:{source:digital,sensor:'digital',style:'black-solid'},
  fixed:{source:fixed,sensor:'analog',style:'black-solid'},
  spin:{source:spin,sensor:'analog',style:'black-solid'},
  buttons:{source:buttons,sensor:'analog',style:'black-solid'}
};
const storageKey='linemavericks.sketch.draft.v1';
const maxSource=131072;
const activity = {
  editing:'Ready to validate or run', validating:'Validating…', ready:'Sketch validated',
  starting:'Starting sketch…', 'running-setup':'Running setup()', 'running-loop':'Running loop()',
  pausing:'Pausing…', paused:'Sketch paused', stopped:'Sketch stopped', boundary:'Arena boundary reached', error:'Sketch error'
};

function download(text,name,type) {
  const url=URL.createObjectURL(new Blob([text],{type}));
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function createSketchPanel(root, hooks) {
  const get=id=>root.querySelector('#'+id);
  const editor=get('sketchSource'), gutter=get('sketchLines'), chooser=get('arenaController');
  const profile=get('sketchProfile'), sensor=get('sketchSensor');
  const consoleOutput=get('sketchSerial');
  let client=null, checker=null, state='editing', latest=null, revision=0, activeRevision=-1;
  let activeSource='', activeConfig=null, validating=false, elapsed=0, ticking=false, lastSequence=0, lastConsoleTime=null;
  let pendingDraft=null, pendingLights=null, lightingBusy=false, pauseOnStart=false;
  let bluetoothPending=false;
  const isCode=()=>chooser.value==='sketch';
  const busy=()=>state.startsWith('running-')||['starting','pausing'].includes(state);
  const text=(id,value)=>{ const element=get(id); if(element.textContent!==value) element.textContent=value; };
  const hardwareInputs=[profile,sensor,get('sketchComparator'),get('sketchPolarity'),get('sketchLeftPolarity'),get('sketchRightPolarity'),get('sketchMaxSpeed')];
  const config=()=>({
    profile:profile.value,sensor:sensor.value,threshold:Number(get('sketchComparator').value),
    darkHigh:get('sketchPolarity').value==='high',maxSpeed:Number(get('sketchMaxSpeed').value),
    polarity:[Number(get('sketchLeftPolarity').value),Number(get('sketchRightPolarity').value)]
  });
  const watchNames=()=>get('sketchWatch').value.trim().split(/[\s,]+/).filter(Boolean).slice(0,20);
  function changeState(next) {
    state=next;
    refresh();
    hooks.state({state,busy:busy(),latest});
  }
  function refresh() {
    text('sketchStatus',validating?'Validating draft…':activity[state]??state);
    text('sketchDraftStatus',activeRevision!==-1&&activeRevision!==revision?'Unapplied changes · restart to use this draft':'');
    text('sketchSensorHelp',sensor.value==='digital'?'Comparator setting is an assumption. Analog reads return only the digital rail levels.':'Simulated 12-bit reflectance. Check your board before relying on analog output in hardware.');
    get('sketchValidate').disabled=validating;
    get('sketchRun').disabled=busy()||state==='paused';
    get('sketchPause').disabled=!state.startsWith('running-')&&state!=='paused';
    text('sketchPause',state==='paused'?'Resume':'Pause');
    get('sketchStop').disabled=!client;
    get('sketchRestart').disabled=!isCode()||['starting','pausing'].includes(state);
    get('sketchReplay').disabled=!latest||!client;
    const bt=latest?.bluetooth;
    get('sketchBluetooth').hidden=!bt;
    const canUseBluetooth=client&&(state.startsWith('running-')||state==='paused')&&!bluetoothPending;
    get('sketchBtConnect').disabled=!canUseBluetooth||!bt?.name;
    get('sketchBtSend').disabled=!canUseBluetooth||!bt?.connected;
    text('sketchBtConnect',bt?.connected?'Disconnect virtual client':'Connect virtual client');
    const btState=bt?.connected?'connected':'waiting for virtual client';
    text('sketchBtStatus',bt?.name?bt.name+' · '+btState:'Waiting for BluetoothSerial.begin()');
    get('sketchUseExampleArena').disabled=!get('sketchExample').value;
    for(const input of hardwareInputs) input.disabled=busy()||state==='paused';
    for(const id of ['sketchCal1','sketchCal2']) get(id).disabled=!state.startsWith('running-');
  }
  function updateEditor() {
    gutter.textContent=Array.from({length:editor.value.split('\n').length},(_,i)=>i+1).join('\n');
    gutter.scrollTop=editor.scrollTop;
  }
  function changed() {
    revision++;
    if(!client&&state==='ready') changeState('editing');
    updateEditor();
    refresh();
    try { localStorage.setItem(storageKey,editor.value); } catch { /* Draft remains available for this session. */ }
  }
  function diagnostic(error) {
    const list=get('sketchDiagnostics');
    const item=document.createElement('li');
    if(error.line) {
      const button=document.createElement('button');
      button.textContent='Error · line '+error.line+', column '+error.column;
      button.addEventListener('click',()=>{
        let offset=0;
        for(let line=1;line<error.line;line++) {
          const next=editor.value.indexOf('\n',offset);
          if(next<0) break;
          offset=next+1;
        }
        const cursor=Math.min(editor.value.length,offset+error.column-1);
        hooks.revealEditor();
        editor.focus();
        editor.setSelectionRange(cursor,cursor);
        const lineHeight=parseFloat(getComputedStyle(editor).lineHeight);
        editor.scrollTop=Math.max(0,(error.line-4)*lineHeight);
        gutter.scrollTop=editor.scrollTop;
      });
      item.append(button,document.createTextNode(' '+error.message));
    } else item.textContent='Error · '+error.message;
    list.replaceChildren(item);
  }
  function serial(data) {
    if(!data?.chunks.length&&!data?.dropped) return;
    let next=consoleOutput.textContent;
    for(const chunk of data.chunks) {
      if(lastConsoleTime===null) next+='['+(chunk.time/1000).toFixed(3)+' s] ';
      next+=chunk.text;
      lastConsoleTime=chunk.text.endsWith('\n')?null:chunk.time;
    }
    if(data.dropped) next+='\n['+data.dropped+' writes omitted]\n';
    next=next.slice(-65536);
    const lines=next.split('\n');
    consoleOutput.textContent=lines.slice(-2000).join('\n');
    if(get('sketchAutoscroll').checked) consoleOutput.scrollTop=consoleOutput.scrollHeight;
  }
  function updateTelemetry(s) {
    text('sketchSensorValues',s.sensors.map((sample,i)=>'S'+i+'  '+sample.raw+' / '+(sample.level?'HIGH':'LOW')).join('\n'));
    text('sketchMotorValues',s.motors.map((motor,i)=>(i?'Right':'Left')+' · '+motor.state+' · '+Math.round(motor.duty*100)+'% PWM · '+(i?s.right:s.left).toFixed(3)+' m/s').join('\n'));
    text('sketchPinValues',s.pins.map(pin=>'GPIO '+String(pin.pin).padStart(2)+'  '+pin.mode+'  '+(pin.duty!==null?Math.round(pin.duty*100)+'%':pin.level?'HIGH':'LOW')).join('\n'));
    text('sketchWatchValues',s.watches.map(w=>w.name+' = '+(w.value??'unavailable')).join('\n'));
  }
  function accept(owner,data) {
    if(owner!==client||!data?.snapshot||data.sequence<=lastSequence) return;
    lastSequence=data.sequence;
    latest=data.snapshot;
    if(latest.state==='boundary'||latest.state==='stopped'||latest.state==='error') held.clear();
    updateTelemetry(latest);
    serial(data.serial);
    const btOutput=get('sketchBtOutput');
    if(data.bluetooth?.text||data.bluetooth?.dropped) {
      const notice=data.bluetooth.dropped?'\n['+data.bluetooth.dropped+' writes omitted]\n':'';
      btOutput.textContent=(btOutput.textContent+data.bluetooth.text+notice).slice(-65536);
      btOutput.scrollTop=btOutput.scrollHeight;
    }
    if(state==='pausing'&&latest.state.startsWith('running-')) return;
    changeState(latest.state);
    if(state.startsWith('running-')&&(pauseOnStart||document.hidden)) {
      pauseOnStart=false;
      pause();
    }
  }
  function failed(owner,error) {
    if(owner!==client) return;
    if(error.snapshot) { latest=error.snapshot; updateTelemetry(latest); }
    else if(latest) updateTelemetry({...latest,left:0,right:0});
    diagnostic(error);
    held.clear();
    changeState('error');
    if(!error.snapshot) {
      owner.close();
      client=null;
      refresh();
    }
  }
  async function command(type,data={}) {
    const owner=client;
    if(!owner) return;
    try { const reply=await owner.request(type,data); accept(owner,reply); return reply; }
    catch(error) { failed(owner,error); }
  }
  function stop(next='stopped') {
    const previous=client;
    if(latest&&next==='stopped') updateTelemetry({...latest,left:0,right:0});
    if(next==='editing') {
      text('sketchSensorValues','Run a sketch to see readings.');
      for(const id of ['sketchMotorValues','sketchPinValues','sketchWatchValues']) text(id,'');
    }
    client=null;
    previous?.close();
    checker?.close();
    checker=null;
    validating=false;
    latest=null;
    elapsed=0;
    ticking=false;
    pauseOnStart=false;
    bluetoothPending=false;
    text('sketchBtOutput','');
    text('sketchBtFeedback','');
    pendingLights=null;
    lightingBusy=false;
    held.clear();
    changeState(next);
  }
  async function validateDraft() {
    if(validating) return;
    const source=editor.value, sourceRevision=revision;
    get('sketchDiagnostics').replaceChildren();
    validating=true;
    refresh();
    const apiProfile=profile.value;
    let worker;
    try {
      worker=new SketchClient();
      checker=worker;
      await worker.request('validate',{source,profile:apiProfile,sourceRevision});
      if(checker!==worker||revision!==sourceRevision) return;
      if(!client) changeState('ready');
      const item=document.createElement('li');
      item.textContent='Valid for the simulator’s supported Arduino subset.';
      get('sketchDiagnostics').append(item);
    } catch(error) {
      if(worker&&worker!==checker) return;
      if(revision===sourceRevision) diagnostic(error);
    } finally {
      worker?.close();
      if(checker===worker||!worker) { checker=null; validating=false; refresh(); }
    }
  }
  async function start() {
    if(['starting','pausing'].includes(state)) return;
    const source=editor.value, sourceRevision=revision, hardware=config();
    const scenery=hooks.scenery();
    stop('editing');
    get('sketchDiagnostics').replaceChildren();
    let owner;
    try {
      owner=new SketchClient();
      client=owner;
      lastSequence=0;
      changeState('starting');
      const reply=await owner.request('start',{source,sourceRevision,config:hardware,...scenery});
      if(owner!==client) return;
      activeRevision=sourceRevision;
      activeSource=source;
      activeConfig=hardware;
      text('sketchSerial','');
      lastConsoleTime=null;
      hooks.newRun();
      accept(owner,reply);
      flushLighting();
      await command('watches',{names:watchNames()});
    } catch(error) {
      if(owner&&owner!==client) return;
      diagnostic(error);
      stop('error');
    }
  }
  function pause() {
    if(state==='starting') { pauseOnStart=true; return; }
    if(!state.startsWith('running-')) return;
    changeState('pausing');
    releaseButtons();
    elapsed=0;
    command('pause');
  }
  function toggle() {
    if(state.startsWith('running-')) pause();
    else if(state==='paused') {
      changeState('starting');
      command('resume');
    } else if(!busy()) start();
  }
  function frame(dt,rate) {
    if(!state.startsWith('running-')||document.hidden) return;
    elapsed=Math.min(100,elapsed+Math.max(0,dt)*rate*1000);
    if(ticking||elapsed<16) return;
    const steps=Math.floor(elapsed),owner=client;
    elapsed-=steps;
    ticking=true;
    owner.request('tick',{steps}).then(reply=>accept(owner,reply)).catch(error=>failed(owner,error)).finally(()=>{
      if(owner===client) ticking=false;
    });
  }
  function chooseMode() {
    stop('editing');
    activeRevision=-1;
    hooks.mode(isCode());
    refresh();
  }
  const draftDialog=get('sketchReplaceDraft');
  function replaceDraft(source,description,settings) {
    const apply=()=>{
      editor.value=source;
      if(settings&&!busy()&&state!=='paused') { sensor.value=settings.sensor; profile.value='3.x'; }
      changed();
      text('sketchExampleHint',description);
    };
    if(!editor.value.trim()||editor.value===source) { apply(); return; }
    pendingDraft=apply;
    draftDialog.returnValue='cancel';
    draftDialog.showModal();
  }
  draftDialog.addEventListener('close',()=>{
    const apply=pendingDraft;
    pendingDraft=null;
    if(draftDialog.returnValue==='replace') apply?.();
  });

  try { editor.value=localStorage.getItem(storageKey)??motor; } catch { editor.value=motor; }
  updateEditor();
  editor.addEventListener('input',changed);
  editor.addEventListener('scroll',()=>{ gutter.scrollTop=editor.scrollTop; });
  for(const input of hardwareInputs) input.addEventListener('change',changed);
  chooser.addEventListener('change',chooseMode);
  get('sketchUseMode').addEventListener('click',()=>{ if(!isCode()){chooser.value='sketch';chooseMode();} });
  get('sketchOpen').addEventListener('click',()=>get('sketchFile').click());
  get('sketchFile').addEventListener('change',async event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file) return;
    if(file.size>maxSource) { diagnostic(new Error('Sketch must be at most 128 KiB.')); return; }
    const previous=revision;
    try {
      const source=await file.text();
      if(previous===revision) replaceDraft(source,'Opened '+file.name+'.');
    } catch(error) { diagnostic(error); }
  });
  get('sketchSave').addEventListener('click',()=>download(editor.value,'linemavericks.ino','text/plain'));
  get('sketchExample').addEventListener('change',refresh);
  get('sketchLoadExample').addEventListener('click',()=>{
    const sample=examples[get('sketchExample').value];
    if(!sample) { diagnostic(new Error('Choose an example first.')); return; }
    replaceDraft(sample.source,'This example uses ESP32 3.x and '+(sample.sensor==='digital'?'the digital comparator':'simulated analog input')+'.',sample);
  });
  get('sketchUseExampleArena').addEventListener('click',()=>{
    const sample=examples[get('sketchExample').value];
    if(sample) hooks.exampleArena(sample.style);
  });
  const editorBox=get('sketchEditorBox');
  get('sketchExpand').addEventListener('click',()=>{
    const expanded=editorBox.classList.toggle('expanded');
    text('sketchExpand',expanded?'Close large editor':'Expand editor');
    get('sketchExpand').setAttribute('aria-expanded',String(expanded));
    editor.focus();
  });
  editorBox.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&editorBox.classList.contains('expanded')) get('sketchExpand').click();
  });
  get('sketchValidate').addEventListener('click',validateDraft);
  get('sketchRun').addEventListener('click',()=>{ if(!isCode()){chooser.value='sketch';chooseMode();} start(); });
  get('sketchPause').addEventListener('click',toggle);
  get('sketchStop').addEventListener('click',()=>stop());
  get('sketchRestart').addEventListener('click',start);
  get('sketchClear').addEventListener('click',()=>{text('sketchSerial','');lastConsoleTime=null;});
  get('sketchBtClear').addEventListener('click',()=>text('sketchBtOutput',''));
  async function bluetoothCommand(type,data) {
    if (!client||bluetoothPending) return;
    const owner=client;
    bluetoothPending=true;
    refresh();
    try {
      const reply=await command(type,data);
      if (owner===client) return reply?.result;
    } finally {
      if (owner===client||!client) { bluetoothPending=false; refresh(); }
    }
  }
  get('sketchBtConnect').addEventListener('click',async()=>{
    const connected=!latest?.bluetooth?.connected;
    const ok=await bluetoothCommand('bluetooth-connect',{connected});
    if(ok===true) text('sketchBtFeedback',connected?'Virtual client connected.':'Virtual client disconnected.');
    if(ok===false) text('sketchBtFeedback','Start Bluetooth in your sketch before connecting.');
  });
  get('sketchBtForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if(get('sketchBtSend').disabled) return;
    const input=get('sketchBtInput'), draft=input.value;
    const message=draft+(get('sketchBtNewline').checked?'\n':'');
    if(!message) return;
    const count=await bluetoothCommand('bluetooth-send',{text:message});
    if(count===undefined) return;
    const length=new TextEncoder().encode(message).length;
    text('sketchBtFeedback',count===length?'Sent '+count+' byte(s).':'Queued '+count+' of '+length+' bytes. Check the connection and allow the sketch to read its input.');
    if(count===length&&input.value===draft) input.value='';
  });
  get('sketchWatch').addEventListener('change',()=>command('watches',{names:watchNames()}));
  get('sketchReplay').addEventListener('click',async()=>{
    const owner=client, source=activeSource, settings=activeConfig, sourceRevision=activeRevision;
    const reply=await command('replay');
    if(reply?.data&&owner===client) download(JSON.stringify({source,settings,sourceRevision,...reply.data},null,2),'linemavericks-run.json','application/json');
  });
  const held=new Set();
  function setButton(index,pressed) {
    if(pressed&&!state.startsWith('running-')) return;
    if(held.has(index)===pressed) return;
    if(pressed) held.add(index); else held.delete(index);
    command('button',{index,pressed});
  }
  function releaseButtons() { for(const index of held) setButton(index,false); }
  ['sketchCal1','sketchCal2'].forEach((id,index)=>{
    const button=get(id);
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0) return;
      button.setPointerCapture(event.pointerId);
      setButton(index,true);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture','blur']) button.addEventListener(type,()=>setButton(index,false));
    button.addEventListener('keydown',event=>{
      if(event.code==='Space'||event.code==='Enter') { event.preventDefault(); setButton(index,true); }
    });
    button.addEventListener('keyup',event=>{
      if(event.code==='Space'||event.code==='Enter') { event.preventDefault(); setButton(index,false); }
    });
  });
  window.addEventListener('blur',releaseButtons);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden){releaseButtons();pause();} });
  async function flushLighting() {
    if(!client||!latest||lightingBusy||!pendingLights) return;
    const owner=client,lights=pendingLights;
    pendingLights=null;
    lightingBusy=true;
    await command('lights',{lights});
    if(owner!==client) return;
    lightingBusy=false;
    flushLighting();
  }
  refresh();
  return {
    isCode,busy,toggle,pause,stop,frame,
    place:pose=>{ if(state==='paused') command('pose',{pose}); },
    setLighting:lights=>{
      if(!client) return;
      pendingLights=lights.map(light=>({...light}));
      flushLighting();
    }
  };
}
