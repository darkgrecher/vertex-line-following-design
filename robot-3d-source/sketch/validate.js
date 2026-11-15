import {fail,parse} from './syntax.js';
import {API,BLUETOOTH_API,CONSTANTS} from './api-spec.js';
import {binary,checked,common,convert,integer,numeric,promote} from './types.js';
import {scanTypes} from './scan.js';

export function validate(source,profile='3.x') {
  if (!['2.x','3.x'].includes(profile)) fail(null,'Choose Arduino-ESP32 2.x or 3.x.');
  const program = parse(source);
  const bluetoothObject = program.bluetoothObject?.value;
  const functions = new Map(), scopes = [new Map()];
  const macroValues = new Map(), resolving = new Set();
  const global = scopes[0];
  let nextId = 0;
  const lookup = name => {
    for (let i=scopes.length-1;i>=0;i--) if (scopes[i].has(name)) return scopes[i].get(name);
  };
  function scoped(fn) {
    scopes.push(new Map());
    try { return fn(); } finally { scopes.pop(); }
  }
  function add(decl) {
    const scope = scopes.at(-1);
    if (decl.type==='void' || scope.has(decl.name) || decl.name===bluetoothObject || API.has(decl.name) || CONSTANTS.has(decl.name) ||
        program.macros.has(decl.name) || (scope===global && functions.has(decl.name))) fail(decl.at,'Invalid or duplicate declaration of '+decl.name+'.');
    decl.id = nextId++;
    scope.set(decl.name,decl);
  }
  if (bluetoothObject &&
    (bluetoothObject==='Serial' || CONSTANTS.has(bluetoothObject) || program.macros.has(bluetoothObject))) {
    fail(program.bluetoothObject,'Choose a different name for the BluetoothSerial object.');
  }
  for (const fn of program.functions) {
    if (fn.name===bluetoothObject || API.has(fn.name) || CONSTANTS.has(fn.name) || program.macros.has(fn.name)) fail(fn.at,'Reserved function name.');
    for (const p of fn.params) {
      if (p.type==='void' || p.persistent || (fn.body&&!p.name)) fail(p.at,'Expected a named parameter in the function definition.');
      if (p.pass!=='value' && (!numeric(p.type) || (p.pass==='reference'&&p.constant))) {
        fail(p.at,'Use a numeric array parameter or a mutable numeric reference.');
      }
    }
    const prior = functions.get(fn.name);
    if (prior && (prior.type!==fn.type || prior.params.length!==fn.params.length ||
      prior.params.some((p,i)=>p.type!==fn.params[i].type || p.pass!==fn.params[i].pass ||
        (p.pass==='array'&&p.constant!==fn.params[i].constant)) || (prior.body&&fn.body))) fail(fn.at,'Conflicting function declaration. Overloads are unsupported.');
    if (!prior || fn.body) functions.set(fn.name,fn);
  }
  for (const name of ['setup','loop']) {
    const fn = functions.get(name);
    if (!fn?.body || fn.type!=='void' || fn.params.length) fail(fn?.at,'Define void '+name+'() with a function body.');
  }
  const requireNumber = e => { if (!numeric(e.type)) fail(e.at,'Expected a numeric expression.'); };
  const requireInteger = e => { if (!integer(e.type)) fail(e.at,'Expected an integer expression.'); };
  const requireType = (e,type) => {
    if (type!=='text') requireNumber(e);
    else if (e.type!=='text') fail(e.at,'Expected a String or text expression.');
  };
  const writeable = e => {
    if (!['name','index'].includes(e.kind) || !e.binding || e.binding.constant || e.type==='array') fail(e.at,'Assignment needs a writable scalar or array element.');
  };
  function macro(name,at) {
    if (macroValues.has(name)) return macroValues.get(name);
    if (resolving.has(name) || resolving.size>=64) fail(at,'Circular or excessively nested #define.');
    resolving.add(name);
    const expr=program.macros.get(name);
    expression(expr,true);
    const value=constant(expr);
    resolving.delete(name);
    const typed={type:expr.type,value};
    macroValues.set(name,typed);
    return typed;
  }
  function rejectConflictingEffects(left,right,at) {
    const a=left.effects??new Map(), b=right.effects??new Map();
    for (const [id,updates] of a) if (b.has(id)&&(updates||b.get(id))) {
      fail(at,'Separate conflicting reads and writes into different statements.');
    }
  }
  function effects(e,children,write) {
    const result=new Map();
    for (const child of children) for (const [id,updated] of child?.effects??[]) result.set(id,updated||result.get(id)||false);
    if (write!==undefined) result.set(write,true);
    e.effects=result;
  }
  function expression(e,macroOnly=false) {
    const visit = child => expression(child,macroOnly);
    switch(e.kind) {
      case 'literal': break;
      case 'name': {
        if (CONSTANTS.has(e.name)) Object.assign(e,{type:'i32',fixed:CONSTANTS.get(e.name)});
        else if (program.macros.has(e.name)) {
          const {type,value}=macro(e.name,e.at);
          Object.assign(e,{type,fixed:value});
        } else {
          const decl=!macroOnly&&lookup(e.name);
          if (!decl) fail(e.at,'Unknown name '+e.name+'.');
          Object.assign(e,{binding:decl,type:decl.length!==undefined||decl.pass==='array'?'array':decl.type});
          e.effects=new Map([[decl.id,false]]);
        }
        break;
      }
      case 'index':
        visit(e.base); visit(e.index); requireInteger(e.index);
        if (e.base.type!=='array' || e.base.kind!=='name') fail(e.at,'Expected a fixed-size array.');
        Object.assign(e,{binding:e.base.binding,type:e.base.binding.type});
        effects(e,[e.base,e.index]);
        break;
      case 'cast':
        visit(e.arg); requireNumber(e.arg);
        if (!numeric(e.to)) fail(e.at,'Expected a numeric cast target.');
        e.type=e.to; effects(e,[e.arg]); break;
      case 'unary':
        if(e.op==='&') fail(e.at,'Address-of is supported only for sscanf output arguments.');
        visit(e.arg); requireNumber(e.arg);
        if (e.op==='~') requireInteger(e.arg);
        if (['++','--'].includes(e.op)) {
          writeable(e.arg); e.type=e.arg.type; effects(e,[e.arg],e.arg.binding.id);
        } else {
          e.type=e.op==='!'?'bool':promote(e.arg.type);
          effects(e,[e.arg]);
        }
        break;
      case 'assign':
      case 'binary': {
        visit(e.left); visit(e.right);
        const assignment=e.kind==='assign', op=assignment?e.op.slice(0,-1):e.op;
        if (!(assignment && e.op==='=' && e.left.type==='text')) requireNumber(e.left);
        requireType(e.right,e.left.type==='text'&&assignment&&e.op==='='?'text':'i32');
        if (assignment) {
          writeable(e.left);
          if (e.right.effects?.get(e.left.binding.id)) fail(e.at,'Separate multiple writes to the same variable.');
          if (e.left.kind==='index') rejectConflictingEffects(e.left.index,e.right,e.at);
        } else if (!['&&','||'].includes(op)) rejectConflictingEffects(e.left,e.right,e.at);
        if (['%','&','|','^','<<','>>'].includes(op)) { requireInteger(e.left); requireInteger(e.right); }
        if (e.op!=='=') e.operandType=['<<','>>'].includes(op)?promote(e.left.type):common(e.left.type,e.right.type);
        e.type=assignment?e.left.type:['==','!=','<','>','<=','>=','&&','||'].includes(op)?'bool':e.operandType;
        effects(e,[e.left,e.right],assignment?e.left.binding.id:undefined);
        break;
      }
      case 'choose':
        visit(e.test); visit(e.yes); visit(e.no);
        requireNumber(e.test);
        if(e.yes.type!=='text'||e.no.type!=='text') [e.yes,e.no].forEach(requireNumber);
        e.type=e.yes.type===e.no.type?e.yes.type:common(e.yes.type,e.no.type);
        effects(e,[e.test,e.yes,e.no]);
        break;
      case 'call': {
        if (macroOnly) fail(e.at,'A #define must be a constant expression.');
        const [receiver, method] = e.name.split('.');
        if (e.name==='sscanf'&&!functions.has(e.name)&&!lookup(e.name)) {
          const [input,format,...targets]=e.args;
          if (!input||format?.kind!=='literal'||format.type!=='text') fail(e.at,'Use sscanf(text, "format", &output, ...) with a literal format.');
          visit(input);
          requireType(input,'text');
          const types=scanTypes(format.value,format.at);
          if (targets.length!==types.length) fail(e.at,'sscanf needs one output argument for each conversion.');
          for (const [i,target] of targets.entries()) {
            if(target.kind!=='unary'||target.op!=='&') fail(target.at,'Pass each sscanf output as &variable.');
            visit(target.arg);
            writeable(target.arg);
            if(target.arg.type!==types[i]) fail(target.at,'sscanf %f needs a float and %d needs an int.');
            effects(target,[target.arg],target.arg.binding.id);
          }
          e.scanTypes=types;
          e.type='i32';
          effects(e,e.args);
          break;
        }
        if(method==='c_str'&&lookup(receiver)?.type==='text') {
          if(e.args.length) fail(e.at,'String.c_str() takes no arguments.');
          e.stringReceiver=visit({kind:'name',name:receiver,at:e.at});
          requireType(e.stringReceiver,'text');
          e.type='text';
          effects(e,[e.stringReceiver]);
          break;
        }
        const bluetooth = method && receiver === bluetoothObject;
        const api=bluetooth?BLUETOOTH_API.get(method):API.get(e.name), fn=functions.get(e.name);
        if (bluetooth && !api) fail(e.at,'Unsupported BluetoothSerial method '+method+' in the simulator.');
        if (!api && !fn?.body) fail(e.at,'Unsupported or undefined function '+e.name+'.');
        if (bluetooth) e.bluetoothMethod=method;
        if (lookup(e.name)) fail(e.at,e.name+' refers to a variable.');
        if (api?.profile && api.profile!==profile) fail(e.at,e.name+' requires Arduino-ESP32 '+api.profile+'.');
        const arities=[api?.arity??fn.params.length].flat();
        if (!arities.includes(e.args.length)) fail(e.at,'Expected '+arities.join(' or ')+' argument(s) for '+e.name+'.');
        for (let i=0;i<e.args.length;i++) {
          const arg=e.args[i]; visit(arg);
          const acceptsText=bluetooth?['begin','print','println','write'].includes(method):['Serial.print','Serial.println','Serial.write'].includes(e.name);
          const param=fn?.params[i];
          if(param?.pass==='array') {
            if (arg.type!=='array'||arg.kind!=='name'||arg.binding.type!==param.type||
                (!param.constant&&arg.binding.constant)) fail(arg.at,'Pass a matching fixed-size array to '+param.name+'.');
          } else if (param?.pass==='reference') {
            writeable(arg);
            if (arg.type!==param.type) fail(arg.at,'Pass a writable '+param.name+' argument of the same type as its reference parameter.');
            effects(arg,[arg],arg.binding.id);
          } else if (!(i===0 && acceptsText && arg.type==='text')) requireType(arg,param?.type??'i32');
          for (let j=0;j<i;j++) rejectConflictingEffects(e.args[j],arg,e.at);
        }
        e.fn=fn;
        e.type=e.name==='ledcWrite'&&profile==='3.x'?'bool':fn?.type??api.type??e.args.reduce((type,arg)=>common(type,arg.type),e.args[0]?.type);
        effects(e,e.args);
        break;
      }
      default: fail(e.at,'Unsupported expression.');
    }
    return e;
  }
  function constant(e) {
    switch(e.kind) {
      case 'literal': return e.value;
      case 'name':
        if ('fixed' in e) return e.fixed;
        if (e.binding.constant && 'fixed' in e.binding) return e.binding.fixed;
        break;
      case 'cast': return convert(constant(e.arg),e.to,e.at);
      case 'choose': return convert(constant(e.test)?constant(e.yes):constant(e.no),e.type,e.at);
      case 'unary': {
        if (['++','--'].includes(e.op)) break;
        const v=constant(e.arg);
        if(e.op==='!') return Number(!v);
        if(e.op==='~') return convert(~v,e.type,e.at);
        return checked(e.op==='-'?-v:v,e.type,e.at);
      }
      case 'binary': {
        const a=constant(e.left);
        if(e.op==='&&') return Number(!!a&&!!constant(e.right));
        if(e.op==='||') return Number(!!a||!!constant(e.right));
        const b=constant(e.right);
        return binary(e.op,convert(a,e.operandType,e.at),['<<','>>'].includes(e.op)?b:convert(b,e.operandType,e.at),e.operandType,e.at);
      }
    }
    fail(e.at,'Expected a compile-time numeric constant.');
  }
  function declaration(d,atGlobal=false) {
    if (d.size!==undefined) {
      if (d.type==='text') fail(d.at,'String arrays are unsupported.');
      if(d.size) { expression(d.size); requireInteger(d.size); }
      const length=d.size?constant(d.size):Array.isArray(d.init)?d.init.length:0;
      if (!Number.isInteger(length)||length<1||length>1024) fail(d.at,'Array size must be a constant between 1 and 1024.');
      if (d.init!==undefined&&(!Array.isArray(d.init)||d.init.length>length)) fail(d.at,'Use a brace initializer that fits the array.');
      d.length=length;
    }
    if (d.constant&&d.init===undefined) fail(d.at,'Initialize the const variable.');
    add(d);
    if (d.init!==undefined) {
      const values=Array.isArray(d.init)?d.init:[d.init];
      for (const e of values) { expression(e); requireType(e,d.type); }
      if (atGlobal || (d.constant && d.length===undefined)) {
        if(atGlobal) {
          const valuesAtStart=values.map(e=>convert(constant(e),d.type,e.at));
          d.initialValues=valuesAtStart;
          if(d.constant&&d.length===undefined) d.fixed=valuesAtStart[0];
        } else {
          try { d.fixed=convert(constant(d.init),d.type,d.at); } catch { /* A runtime const initializer is allowed. */ }
        }
      }
    }
  }
  function statement(s,fn,loops=0) {
    const condition = e => { if (e) requireNumber(expression(e)); };
    switch(s.kind) {
      case 'empty': break;
      case 'block': scoped(()=>s.list.forEach(item=>statement(item,fn,loops))); break;
      case 'declarations': s.list.forEach(d=>declaration(d)); break;
      case 'expression': expression(s.value); break;
      case 'if':
        condition(s.test);
        scoped(()=>statement(s.yes,fn,loops));
        if(s.no) scoped(()=>statement(s.no,fn,loops));
        break;
      case 'while':
      case 'do':
        condition(s.test);
        scoped(()=>statement(s.body,fn,loops+1));
        break;
      case 'for':
        scoped(()=>{
          if(s.init) statement(s.init,fn,loops);
          condition(s.test);
          if(s.next) expression(s.next);
          scoped(()=>statement(s.body,fn,loops+1));
        });
        break;
      case 'break':
      case 'continue':
        if(!loops) fail(s.at,s.kind+' must be inside a loop.');
        break;
      case 'return':
        if (!!s.value===(fn.type==='void')) fail(s.at,fn.type==='void'?'Return without a value from void.':'Return a value from '+fn.name+'.');
        if(s.value) requireType(expression(s.value),fn.type);
        break;
    }
  }
  for(const [name,e] of program.macros) macro(name,e.at);
  for(const d of program.globals) declaration(d,true);
  for(const fn of functions.values()) if(fn.body) scoped(()=>{
    fn.params.forEach(add);
    fn.body.list.forEach(s=>statement(s,fn));
  });
  return {globals:program.globals,functions,bluetoothObject};
}
