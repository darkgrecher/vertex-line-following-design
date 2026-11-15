import {fail} from './syntax.js';
import {convert} from './types.js';

export function scanTypes(format, at) {
  const tokens = format.trim().split(/\s+/);
  if (tokens.length > 32 || tokens.some(token => token !== '%f' && token !== '%d')) {
    fail(at,'sscanf supports up to 32 whitespace-separated %f and %d conversions.');
  }
  return tokens.map(token => token === '%f' ? 'f32' : 'i32');
}

export function scanNumbers(text, types, targets, at) {
  const input = text.split('\0',1)[0];
  let offset = 0, count = 0;
  const float = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
  const integer = /[+-]?\d+/y;
  for (const [storage,key] of targets) {
    while (offset < input.length && /[ \t\r\n\v\f]/.test(input[offset])) offset++;
    if (offset === input.length) return count || -1;
    const type = types[count], pattern = type === 'f32' ? float : integer;
    pattern.lastIndex = offset;
    const match = pattern.exec(input);
    if (!match) break;
    const value = Number(match[0]);
    if (type === 'i32' && (value < -2147483648 || value > 2147483647)) {
      fail(at,'sscanf integer is outside the signed 32-bit range.');
    }
    storage[key] = convert(value,type,at);
    count++;
    offset = pattern.lastIndex;
  }
  return count;
}
