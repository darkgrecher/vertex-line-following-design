export class SketchError extends Error {
  constructor(at, message) {
    super(message);
    this.line = at?.line ?? 1;
    this.column = at?.column ?? 1;
  }
}
export const fail = (at, message) => { throw new SketchError(at, message); };

export const TYPES = new Map(Object.entries({
  void:'void', bool:'bool', char:'char', byte:'u8', int8_t:'i8', uint8_t:'u8',
  int16_t:'i16', uint16_t:'u16', int32_t:'i32', uint32_t:'u32',
  int:'i32', long:'long', signed:'i32', 'signed int':'i32', 'signed long':'long',
  short:'i16', 'short int':'i16', unsigned:'u32', 'unsigned int':'u32',
  'unsigned short':'u16', 'unsigned long':'ulong', 'unsigned char':'u8',
  'signed char':'i8', float:'f32', double:'f64', size_t:'u32', String:'text'
}));

function tokens(source) {
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > 131072) {
    fail(null, 'Sketch must be at most 128 KiB.');
  }
  const pattern = /(?:[ \t\f]+|\r\n?|\n)|(\/\/[^\r\n]*|\/\*[\s\S]*?\*\/)|(#[^\r\n]*)|([A-Za-z_]\w*)|((?:0[xX][0-9a-fA-F]+|0[bB][01]+)(?:[uU][lL]?|[lL][uU]?)?|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?(?:[fF]|[uU][lL]?|[lL][uU]?)?)|("(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*')|(<<=|>>=|\+\+|--|&&|\|\||==|!=|<=|>=|<<|>>|[+\-*/%&|^]=|[{}()[\];,.?:+\-*/%&|^~!=<>])/y;
  let index = 0, line = 1, column = 1;
  const result = [];
  while (index < source.length) {
    pattern.lastIndex = index;
    const match = pattern.exec(source);
    if (!match) fail({line,column}, 'Unsupported token or unterminated literal.');
    const [value, comment, directive, identifier, numeric, string, symbol] = match;
    if (source.startsWith('/*', index) && !comment) fail({line,column}, 'Unterminated block comment.');
    if (comment || directive || identifier || numeric || string || symbol) {
      if (!comment) result.push({value, line, column, kind: directive?'directive':identifier?'name':numeric?'number':string?'string':'symbol'});
    }
    const rows = value.split(/\r\n?|\n/);
    if (rows.length > 1) { line += rows.length - 1; column = rows.at(-1).length + 1; }
    else column += value.length;
    index = pattern.lastIndex;
    if (result.length > 24000) fail({line,column}, 'Sketch exceeds the 24,000-token limit.');
  }
  result.push({value:'<end>', kind:'end', line, column});
  return result;
}

const groups = [
  ['=','+=','-=','*=','/=','%=','&=','|=','^=','<<=','>>='], ['?'],
  ['||'], ['&&'], ['|'], ['^'], ['&'], ['==','!='], ['<','<=','>','>='],
  ['<<','>>'], ['+','-'], ['*','/','%']
];
const precedence = new Map(groups.flatMap((group, i) => group.map(op => [op,i+1])));
const node = (at, kind, data = {}) => ({at,kind,...data});
const reserved = new Set('void const static if else for while do break continue return true false switch case default class struct namespace using new delete auto enum typedef goto sizeof volatile extern inline register union template nullptr asm'.split(' '));

export function parse(source) {
  let input = tokens(source), pos = 0, depth = 0;
  const globals = [], functions = [], macros = new Map();
  let bluetoothHeader = false, bluetoothObject = null;
  const peek = () => input[pos];
  const take = () => {
    const token = peek();
    if (token.kind === 'end') fail(token,'Unexpected end of sketch.');
    pos++;
    return token;
  };
  const eat = value => peek().value === value ? take() : null;
  const need = value => eat(value) ?? fail(peek(), 'Expected "' + value + '", found "' + peek().value + '".');
  const name = () => {
    const token = take();
    if (token.kind !== 'name' || reserved.has(token.value) || TYPES.has(token.value)) fail(token,'Expected an identifier.');
    return token;
  };
  function bounded(fn) {
    const at = peek();
    if (++depth > 100) fail(at,'Sketch nesting exceeds 100 levels.');
    try { return fn(); } finally { depth--; }
  }
  function type() {
    const at = take();
    let key = at.value;
    while (input[pos]?.kind === 'name' && TYPES.has(key + ' ' + peek().value)) key += ' ' + take().value;
    return TYPES.get(key) ?? fail(at,'Unsupported type "' + key + '". Expected an Arduino scalar type.');
  }
  function qualifiers() {
    let constant = false, persistent = false;
    while (['const','static'].includes(peek().value)) {
      if (take().value === 'const') constant = true;
      else persistent = true;
    }
    return {constant,persistent,type:type()};
  }
  function literal(at) {
    if (at.kind === 'string') {
      const decoded = at.value.slice(1,-1).replace(/\\(.)/g, (_, key) => {
        const escapes = {n:'\n',r:'\r',t:'\t','0':'\0','\\':'\\','"':'"',"'":"'"};
        return escapes[key] ?? fail(at,'Unsupported escape \\' + key + '.');
      });
      if (at.value[0] === "'") {
        if (decoded.length !== 1 || decoded.charCodeAt(0) > 127) fail(at,'Expected one ASCII character.');
        return node(at,'literal',{value:decoded.charCodeAt(0),type:'char'});
      }
      return node(at,'literal',{value:decoded,type:'text'});
    }
    const raw = at.value;
    const based = /^0[xb]/i.test(raw);
    if (!based && /[.ef]/i.test(raw)) {
      const isFloat = /f$/i.test(raw);
      const value = Number(raw.replace(/f$/i,''));
      if (!Number.isFinite(value) || (isFloat && !Number.isFinite(Math.fround(value)))) fail(at,'Floating constant is out of range.');
      return node(at,'literal',{value:isFloat?Math.fround(value):value,type:isFloat?'f32':'f64'});
    }
    const suffix = raw.match(/[ul]+$/i)?.[0].toLowerCase() ?? '';
    const digits = raw.slice(0,raw.length-suffix.length);
    const octal = /^0\d/.test(digits);
    if (octal && /[89]/.test(digits)) fail(at,'Invalid octal constant.');
    const value = octal?parseInt(digits,8):Number(digits);
    if (!Number.isSafeInteger(value) || value > 0xffffffff || (value > 0x7fffffff && !based && !octal && !suffix.includes('u'))) {
      fail(at,'Integer constant is out of range for this subset. Use an unsigned suffix where appropriate.');
    }
    const unsigned = suffix.includes('u') || value > 0x7fffffff;
    return node(at,'literal',{value,type:suffix.includes('l')?(unsigned?'ulong':'long'):(unsigned?'u32':'i32')});
  }
  function primary() {
    const at = take(), value = at.value;
    if (['+','-','!','~','++','--','&'].includes(value)) return node(at,'unary',{op:value,arg:bounded(primary)});
    let result;
    if (value === '(') {
      if (TYPES.has(peek().value)) {
        const to = type();
        need(')');
        return node(at,'cast',{to,arg:bounded(primary)});
      }
      result = expr();
      need(')');
    } else if (['string','number'].includes(at.kind)) result = literal(at);
    else if (value === 'true' || value === 'false') result = node(at,'literal',{type:'bool',value:Number(value === 'true')});
    else if (at.kind === 'name' && !reserved.has(value)) {
      const member = eat('.') ? '.' + name().value : '';
      result = node(at,'name',{name:value + member});
    } else fail(at, 'Expected an expression. Unsupported syntax near "' + value + '".');
    for (let n = 0; n < 40; n++) {
      if (eat('[')) { result = node(at,'index',{base:result,index:expr()}); need(']'); }
      else if (eat('(')) {
        const args = [];
        if (!eat(')')) { do { args.push(expr()); } while(eat(',')); need(')'); }
        if (result.kind !== 'name') fail(at,'Only named functions may be called.');
        if (TYPES.has(result.name) && args.length === 1) result = node(at,'cast',{to:TYPES.get(result.name),arg:args[0]});
        else result = node(at,'call',{name:result.name,args});
      } else if (['++','--'].includes(peek().value)) result = node(at,'unary',{op:take().value,arg:result,post:true});
      else return result;
    }
    fail(at,'Expression has too many chained operations.');
  }
  function expr(min = 1) {
    return bounded(() => {
      let left = primary(), count = 0;
      while ((precedence.get(peek().value) ?? 0) >= min) {
        const op = take(), level = precedence.get(op.value);
        if (++count > 100) fail(op,'Expression is too complex.');
        if (op.value === '?') {
          const yes = expr();
          need(':');
          left = node(op,'choose',{test:left,yes,no:expr(1)});
        } else left = node(op,level === 1?'assign':'binary',{op:op.value,left,right:expr(level === 1?level:level+1)});
      }
      return left;
    });
  }
  function declarations(spec, first) {
    const items = [];
    let id = first;
    do {
      let size;
      if (eat('[')) { size = peek().value === ']' ? null : expr(); need(']'); }
      let init;
      if (eat('=')) {
        if (size !== undefined && eat('{')) {
          init = [];
          while (peek().value !== '}') {
            init.push(expr());
            if (!eat(',')) break;
          }
          need('}');
        } else init = expr();
      }
      items.push(node(id,'decl',{...spec,name:id.value,size,init}));
      if (!eat(',')) break;
      id = name();
    } while (true);
    need(';');
    return items;
  }
  const isDeclaration = () => TYPES.has(peek().value) || ['const','static'].includes(peek().value);
  function statement() {
    return bounded(() => {
      const at = peek(), kind = at.value;
      if (eat('{')) {
        const list = [];
        while (!eat('}')) list.push(statement());
        return node(at,'block',{list});
      }
      if (eat(';')) return node(at,'empty');
      if (isDeclaration()) return node(at,'declarations',{list:declarations(qualifiers(),name())});
      if (eat('if')) {
        need('('); const test = expr(); need(')');
        return node(at,'if',{test,yes:statement(),no:eat('else')?statement():null});
      }
      if (eat('while')) {
        need('('); const test = expr(); need(')');
        return node(at,'while',{test,body:statement()});
      }
      if (eat('do')) {
        const body = statement();
        need('while'); need('('); const test = expr(); need(')'); need(';');
        return node(at,'do',{test,body});
      }
      if (eat('for')) {
        need('(');
        const init = isDeclaration()?node(peek(),'declarations',{list:declarations(qualifiers(),name())}):
          eat(';')?null:node(peek(),'expression',{value:expr()});
        if (init?.kind === 'expression') need(';');
        const test = peek().value === ';'?null:expr(); need(';');
        const next = peek().value === ')'?null:expr(); need(')');
        return node(at,'for',{init,test,next,body:statement()});
      }
      if (['break','continue'].includes(kind)) { take(); need(';'); return node(at,kind); }
      if (eat('return')) {
        const value = peek().value === ';'?null:expr();
        need(';'); return node(at,'return',{value});
      }
      const value = expr(); need(';');
      return node(at,'expression',{value});
    });
  }
  while (peek().kind !== 'end') {
    if (peek().kind === 'directive') {
      const at = take();
      const text = at.value.replace(/\/\/.*$/,'');
      if (/^#\s*include\s*(?:<Arduino\.h>|"Arduino\.h")\s*$/.test(text)) continue;
      if (/^#\s*include\s*(?:<BluetoothSerial\.h>|"BluetoothSerial\.h")\s*$/.test(text)) {
        bluetoothHeader = true;
        continue;
      }
      const define = text.match(/^#\s*define\s+([A-Za-z_]\w*)[ \t]+(.+)$/);
      if (!define) fail(at,/^#\s*include\b/.test(text)?'Unsupported library. Arduino.h and a subset of BluetoothSerial.h are available.':'Unsupported preprocessor directive. Use a constant #define or const declaration.');
      if (macros.has(define[1]) || reserved.has(define[1]) || TYPES.has(define[1])) fail(at,'Invalid or duplicate constant name.');
      const saved = input, savedPos = pos;
      input = tokens(' '.repeat(text.indexOf(define[2]))+define[2]).map(t=>({...t,line:at.line,column:at.column+t.column-1}));
      pos = 0;
      macros.set(define[1],expr());
      if (peek().kind !== 'end') fail(peek(),'Expected a constant expression.');
      input = saved; pos = savedPos;
      continue;
    }
    if (eat('BluetoothSerial')) {
      const id = name();
      if (!bluetoothHeader) fail(id,'Add #include <BluetoothSerial.h> before declaring the BluetoothSerial object.');
      if (bluetoothObject) fail(id,'Only one global BluetoothSerial object is supported.');
      need(';');
      bluetoothObject = id;
      continue;
    }
    const spec = qualifiers(), id = name();
    if (!eat('(')) { globals.push(...declarations(spec,id)); continue; }
    if (spec.constant) fail(id,'Function return qualifiers are unsupported.');
    const params = [];
    if (!eat(')')) {
      if (peek().value === 'void' && input[pos+1].value === ')') take();
      else do {
        const param = qualifiers(), at = peek();
        let pass = eat('*') ? 'array' : eat('&') ? 'reference' : 'value';
        const paramName = peek().value === ')' || peek().value === ',' ? null : name().value;
        if (eat('[')) {
          if (pass !== 'value') fail(at,'Expected a single array or reference parameter.');
          need(']');
          pass = 'array';
        }
        params.push(node(at,'decl',{...param,name:paramName,pass}));
      } while (eat(','));
      need(')');
    }
    const body = eat(';')?null:statement();
    if (body && body.kind !== 'block') fail(body.at,'Expected a function body in braces.');
    functions.push(node(id,'function',{...spec,name:id.value,params,body}));
  }
  return {globals,functions,macros,bluetoothObject};
}
