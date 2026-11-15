import {fail} from './syntax.js';

export const floating = type => type === 'f32' || type === 'f64';
export const unsigned = type => ['u8','u16','u32','ulong'].includes(type);
export const numeric = type => !!type && !['text','void','array'].includes(type);
export const integer = type => numeric(type) && !floating(type);
export const promote = type => ['bool','char','i8','u8','i16','u16'].includes(type)?'i32':type;

export function common(a,b) {
  if (a === 'f64' || b === 'f64') return 'f64';
  if (a === 'f32' || b === 'f32') return 'f32';
  a = promote(a);
  b = promote(b);
  if (a === 'ulong' || b === 'ulong') return 'ulong';
  if (a === 'long' || b === 'long') return unsigned(a)||unsigned(b)?'ulong':'long';
  return unsigned(a)||unsigned(b)?'u32':'i32';
}

const bits = {char:8,i8:8,u8:8,i16:16,u16:16,i32:32,u32:32,long:32,ulong:32};
export function convert(value,to,at) {
  if (to==='text') {
    if (typeof value !== 'string') fail(at,'Expected text.');
    if (value.length>4096) fail(at,'String exceeds the 4,096-character limit.');
    return value;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(at,'Expected a finite numeric value.');
  if (to === 'bool') return Number(value !== 0);
  if (floating(to)) {
    const result = to === 'f32'?Math.fround(value):value;
    if (!Number.isFinite(result)) fail(at,'Floating-point overflow.');
    return result;
  }
  const width = bits[to];
  if (!width) fail(at,'Unsupported conversion.');
  const span = 2 ** width;
  const reduced = ((Math.trunc(value) % span) + span) % span;
  return !unsigned(to)&&reduced>=span/2?reduced-span:reduced;
}

export function checked(value,type,at) {
  if (['i32','long'].includes(type) && (value < -2147483648 || value > 2147483647)) fail(at,'Signed 32-bit arithmetic overflow.');
  return convert(value,type,at);
}

export function binary(op,a,b,type,at) {
  const isUnsigned = unsigned(type);
  switch(op) {
    case '+': return checked(a+b,type,at);
    case '-': return checked(a-b,type,at);
    case '*': return isUnsigned ? Math.imul(a,b)>>>0 : checked(a*b,type,at);
    case '/':
    case '%':
      if (b===0) fail(at,'Division by zero.');
      if (a===-2147483648 && b===-1 && ['i32','long'].includes(type)) fail(at,'Signed 32-bit arithmetic overflow.');
      if (op==='%') return convert(a%b,type,at);
      return checked(integer(type)?Math.trunc(a/b):a/b,type,at);
    case '==': return Number(a===b);
    case '!=': return Number(a!==b);
    case '<': return Number(a<b);
    case '>': return Number(a>b);
    case '<=': return Number(a<=b);
    case '>=': return Number(a>=b);
    case '&': return convert(a&b,type,at);
    case '|': return convert(a|b,type,at);
    case '^': return convert(a^b,type,at);
    case '<<':
    case '>>':
      if (b<0 || b>31) fail(at,'Shift count must be between 0 and 31.');
      if (op==='<<') {
        if (!isUnsigned && a<0) fail(at,'Signed left shift of a negative value.');
        return convert(a<<b,type,at);
      }
      return isUnsigned?a>>>b:a>>b;
    default: fail(at,'Unsupported operator '+op+'.');
  }
}
