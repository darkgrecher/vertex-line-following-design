import {fail} from './syntax.js';
import {binary,checked,convert,promote} from './types.js';
import {scanNumbers} from './scan.js';

const UNSET = Symbol('uninitialized');

export class Interpreter {
  constructor(program, board) {
    this.program = program;
    this.board = board;
    this.globals = {cells:new Map(),parent:null};
    this.statics = new Map();
    this.callDepth = 0;
    this.cellsUsed = 0;
    this.phase = 'setup';
    for (const d of program.globals) {
      this.globals.cells.set(d.id,this.cell(d,true,d.initialValues??[]));
    }
    this.execution = this.run();
  }
  cell(d,zero,values) {
    this.cellsUsed += d.length??1;
    if (this.cellsUsed>32768) fail(d.at,'Interpreter variable storage limit exceeded.');
    const fill = d.type==='text'?'':zero||values.length?0:UNSET;
    return {value:d.length===undefined?values[0]??fill:Array.from({length:d.length},(_,i)=>values[i]??fill)};
  }
  *scope(parent, callback) {
    const env = {cells:new Map(),parent};
    try { return yield* callback(env); }
    finally {
      for (const cell of env.cells.values()) if (!cell.persistent&&!cell.borrowed) this.cellsUsed -= Array.isArray(cell.value)?cell.value.length:1;
    }
  }
  getCell(env,d,at) {
    for (let current=env;current;current=current.parent) if (current.cells.has(d.id)) return current.cells.get(d.id);
    fail(at,'Variable '+d.name+' is unavailable.');
  }
  *target(e,env) {
    const cell = this.getCell(env,e.binding,e.at);
    if (e.kind==='name') return cell.target??[cell,'value'];
    const index = yield* this.evaluate(e.index,env);
    if (index<0 || index>=cell.value.length) fail(e.at,'Array index '+index+' is outside '+e.binding.name+'.');
    return [cell.value,index];
  }
  read(storage, key, at) {
    const value = storage[key];
    if (value===UNSET) fail(at,'Read of an uninitialized variable or array element.');
    return value;
  }
  operation(e,op,a,b) {
    const type=e.operandType;
    return binary(op,convert(a,type,e.at),['<<','>>'].includes(op)?b:convert(b,type,e.at),type,e.at);
  }
  *evaluate(e,env) {
    yield;
    switch(e.kind) {
      case 'literal': return e.value;
      case 'name':
      case 'index': {
        if ('fixed' in e) return e.fixed;
        const [storage,key] = yield* this.target(e,env);
        return this.read(storage,key,e.at);
      }
      case 'cast': return convert(yield* this.evaluate(e.arg,env),e.to,e.at);
      case 'choose': {
        const choice = (yield* this.evaluate(e.test,env))?e.yes:e.no;
        return convert(yield* this.evaluate(choice,env),e.type,e.at);
      }
      case 'unary': {
        if (['++','--'].includes(e.op)) {
          const [storage,key] = yield* this.target(e.arg,env);
          const previous = this.read(storage,key,e.at);
          const result = checked(previous+(e.op==='++'?1:-1),promote(e.type),e.at);
          storage[key] = convert(result,e.type,e.at);
          return e.post?previous:storage[key];
        }
        const value = yield* this.evaluate(e.arg,env);
        if (e.op==='!') return Number(!value);
        if (e.op==='~') return convert(~value,e.type,e.at);
        return checked(e.op==='-'?-value:value,e.type,e.at);
      }
      case 'binary': {
        const left = yield* this.evaluate(e.left,env);
        if (e.op==='&&'&&!left) return 0;
        if (e.op==='||'&&left) return 1;
        const right = yield* this.evaluate(e.right,env);
        return ['||','&&'].includes(e.op)?Number(!!right):this.operation(e,e.op,left,right);
      }
      case 'assign': {
        const right = yield* this.evaluate(e.right,env);
        const [storage,key] = yield* this.target(e.left,env);
        const value = e.op==='='?right:this.operation(e,e.op.slice(0,-1),this.read(storage,key,e.at),right);
        storage[key] = convert(value,e.left.type,e.at);
        return storage[key];
      }
      case 'call': {
        if (e.stringReceiver) return yield* this.evaluate(e.stringReceiver,env);
        if (e.scanTypes) {
          const input=yield* this.evaluate(e.args[0],env);
          const targets=[];
          for (const output of e.args.slice(2)) targets.push(yield* this.target(output.arg,env));
          return scanNumbers(input,e.scanTypes,targets,e.at);
        }
        const args = [];
        for (const [index,arg] of e.args.entries()) {
          switch (e.fn?.params[index].pass) {
            case 'reference': args.push(yield* this.target(arg,env)); break;
            default: args.push(yield* this.evaluate(arg,env));
          }
        }
        if (e.fn) return yield* this.call(e.fn,args,e.at);
        if (e.bluetoothMethod==='readStringUntil') return yield* this.board.readBluetoothString(args[0],e.at);
        const result = this.board.invoke(e,args);
        if (result?.wake!==undefined) yield result;
        return e.type==='void'?undefined:convert(result,e.type,e.at);
      }
    }
    fail(e.at,'Invalid interpreter instruction.');
  }
  *declare(d,env) {
    if (d.persistent && this.statics.has(d.id)) {
      env.cells.set(d.id,this.statics.get(d.id));
      return;
    }
    const cell = this.cell(d,d.persistent,[]);
    env.cells.set(d.id,cell);
    if (d.init!==undefined) {
      if (d.length===undefined) cell.value=convert(yield* this.evaluate(d.init,env),d.type,d.at);
      else {
        for(let i=0;i<d.init.length;i++) cell.value[i]=convert(yield* this.evaluate(d.init[i],env),d.type,d.at);
        cell.value.fill(0,d.init.length);
      }
    }
    if (d.persistent) { cell.persistent=true; this.statics.set(d.id,cell); }
  }
  *statements(list,env) {
    for (const stmt of list) {
      const flow = yield* this.execute(stmt,env);
      if (flow) return flow;
    }
  }
  *loop(s,env) {
    if(s.init) yield* this.execute(s.init,env);
    let first = true;
    while ((first&&s.kind==='do') || !s.test || (yield* this.evaluate(s.test,env))) {
      first = false;
      const flow = yield* this.scope(env,inner=>this.execute(s.body,inner));
      if(flow?.kind==='return') return flow;
      if(flow?.kind==='break') return;
      if(s.next) yield* this.evaluate(s.next,env);
    }
  }
  *execute(s,env) {
    yield;
    switch(s.kind) {
      case 'empty': return;
      case 'block': return yield* this.scope(env,inner=>this.statements(s.list,inner));
      case 'declarations':
        for (const d of s.list) yield* this.declare(d,env);
        return;
      case 'expression': yield* this.evaluate(s.value,env); return;
      case 'if': {
        const branch = (yield* this.evaluate(s.test,env))?s.yes:s.no;
        if(branch) return yield* this.scope(env,inner=>this.execute(branch,inner));
        return;
      }
      case 'for': return yield* this.scope(env,inner=>this.loop(s,inner));
      case 'while':
      case 'do': return yield* this.loop(s,env);
      case 'break':
      case 'continue': return {kind:s.kind};
      case 'return': return {kind:'return',value:s.value?(yield* this.evaluate(s.value,env)):undefined};
    }
  }
  *call(fn,args,at) {
    if (++this.callDepth>64) fail(at,'Function call depth exceeds 64.');
    try {
      const flow = yield* this.scope(this.globals,function* (env) {
        fn.params.forEach((p,i)=>{
          let cell;
          if (p.pass==='array') cell={borrowed:true,value:args[i]};
          else if (p.pass==='reference') cell={borrowed:true,target:args[i]};
          else cell=this.cell(p,false,[convert(args[i],p.type,at)]);
          env.cells.set(p.id,cell);
        });
        return yield* this.statements(fn.body.list,env);
      }.bind(this));
      if (fn.type==='void') return;
      if (!flow) fail(fn.at,fn.name+' ended without returning a value.');
      return convert(flow.value,fn.type,at);
    } finally { this.callDepth--; }
  }
  *run() {
    yield* this.call(this.program.functions.get('setup'),[]);
    this.phase='loop';
    while (true) {
      yield* this.call(this.program.functions.get('loop'),[]);
      yield;
    }
  }
  watch(names) {
    return names.map(name=>{
      const match=/^([A-Za-z_]\w*)(?:\[(\d+)\])?$/.exec(name);
      const d=match&&this.program.globals.find(item=>item.name===match[1]);
      if(!d) return {name,value:null};
      const raw=this.globals.cells.get(d.id).value;
      const value=Array.isArray(raw)?raw[Number(match[2])]:match[2]===undefined?raw:null;
      return {name,value:typeof value==='number'||typeof value==='string'?value:null};
    });
  }
}
