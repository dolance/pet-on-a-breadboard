export const LIMITS = Object.freeze({ instructions: 64, eventSteps: 64, ram: 16 });

export const OPCODES = Object.freeze({
  LDI: 0x01, ADDI: 0x02, LOAD: 0x03, STORE: 0x04, SENSE: 0x05,
  JNZ: 0x06, JMP: 0x07, HALT: 0x08, XORI: 0x09,
});
export const PORTS = Object.freeze({ EAT: 0, NAP: 1, ALARM: 2, TICK: 3 });
export const ADDRESSES = Object.freeze({ HUNGER: 0, MOOD: 1 });
export const MOOD = Object.freeze({ calm: 0, angry: 1, asleep: 2 });
export const DEFAULT_WIRES = Object.freeze({ feed: 'ALARM', nap: 'NAP' });
export const WIRE_ENDPOINTS = Object.freeze(['EAT', 'NAP', 'ALARM']);

const names = Object.keys(OPCODES);
const ports = Object.keys(PORTS);
const isBranch = (operation) => operation === 'JMP' || operation === 'JNZ';
const isMemory = (operation) => operation === 'LOAD' || operation === 'STORE';

export const hex = (value) => value.toString(16).toUpperCase().padStart(2, '0');
export const bits = (value) => value.toString(2).padStart(2, '0');

export function initialMemory() {
  const memory = new Uint8Array(LIMITS.ram);
  memory[ADDRESSES.HUNGER] = 3;
  memory[ADDRESSES.MOOD] = MOOD.asleep;
  return memory;
}

export function routeSignal(button, wires) {
  if (button === 'tick') return 'TICK';
  if (!Object.hasOwn(DEFAULT_WIRES, button) || !WIRE_ENDPOINTS.includes(wires[button])) {
    throw new Error('The button needs a valid signal endpoint.');
  }
  return wires[button];
}

export class AssemblyError extends Error {
  constructor(line, message) {
    super('Line ' + line + ': ' + message);
    this.name = 'AssemblyError';
    this.line = line;
  }
}

function literal(token, line) {
  if (!/^(?:[0-9]+|0X[0-9A-F]+)$/.test(token)) {
    throw new AssemblyError(line, 'Expected a decimal or hexadecimal byte, got ' + token + '.');
  }
  const value = Number(token);
  if (value > 255) throw new AssemblyError(line, 'A byte must be between 0 and 255.');
  return value;
}

function encodeOperand(instruction, labels, size) {
  const { operation, operand, line } = instruction;
  if (operation === 'HALT') return 0;

  if (isBranch(operation)) {
    if (!labels.has(operand)) throw new AssemblyError(line, 'Undefined label ' + operand + '.');
    const target = labels.get(operand);
    if (target >= size) throw new AssemblyError(line, 'Label ' + operand + ' has no instruction.');
    return target;
  }
  if (operation === 'SENSE') {
    if (!Object.hasOwn(PORTS, operand)) {
      throw new AssemblyError(line, 'SENSE expects EAT, NAP, ALARM, or TICK.');
    }
    return PORTS[operand];
  }
  if (isMemory(operation) && Object.hasOwn(ADDRESSES, operand)) return ADDRESSES[operand];

  const value = literal(operand, line);
  if (isMemory(operation) && value >= LIMITS.ram) {
    throw new AssemblyError(line, 'RAM addresses must be between 0x00 and 0x0F.');
  }
  return value;
}

export function assemble(source) {
  const labels = new Map();
  const instructions = [];
  for (const [index, text] of source.split(/\r?\n/).entries()) {
    const line = index + 1;
    let code = text.split('#', 1)[0].trim().toUpperCase();
    if (!code) continue;
    const label = code.match(/^([A-Z_][A-Z0-9_]*):\s*/);
    if (label) {
      if (labels.has(label[1])) throw new AssemblyError(line, 'Duplicate label ' + label[1] + '.');
      labels.set(label[1], instructions.length * 2);
      code = code.slice(label[0].length);
      if (!code) continue;
    }
    const [operation, operand, extra] = code.split(/\s+/);
    if (!Object.hasOwn(OPCODES, operation)) {
      throw new AssemblyError(line, 'Unknown instruction ' + operation + '.');
    }
    if (operation === 'HALT' ? operand : !operand || extra) {
      throw new AssemblyError(line, operation === 'HALT'
        ? 'HALT takes no operand.' : operation + ' requires exactly one operand.');
    }
    if (instructions.length >= LIMITS.instructions) {
      throw new AssemblyError(line, 'The program can contain at most 64 instructions.');
    }
    instructions.push({ operation, operand, line });
  }
  if (!instructions.length) throw new AssemblyError(1, 'Enter at least one instruction.');

  const bytes = new Uint8Array(instructions.length * 2);
  for (const [index, instruction] of instructions.entries()) {
    bytes[index * 2] = OPCODES[instruction.operation];
    bytes[index * 2 + 1] = encodeOperand(instruction, labels, bytes.length);
  }
  return { bytes, lines: instructions.map(({ line }) => line) };
}

export function decode(bytes, pc) {
  if (!Number.isInteger(pc) || pc < 0 || pc % 2 || pc + 1 >= bytes.length) {
    throw new Error('No instruction at byte address ' + pc + '.');
  }
  const opcode = bytes[pc];
  const operand = bytes[pc + 1];
  const operation = names[opcode - 1];
  if (!operation) throw new Error('Unknown opcode 0x' + hex(opcode) + '.');

  let display = '0x' + hex(operand);
  if (operation === 'SENSE') {
    display = ports[operand];
    if (!display) throw new Error('Unknown input port 0x' + hex(operand) + '.');
  } else if (operation === 'HALT') {
    if (operand !== 0) throw new Error('HALT requires a zero operand byte.');
    display = '';
  } else if (isBranch(operation) && (operand % 2 || operand >= bytes.length)) {
    throw new Error('Invalid branch address 0x' + hex(operand) + '.');
  } else if (isMemory(operation) && operand >= LIMITS.ram) {
    throw new Error('Invalid RAM address 0x' + hex(operand) + '.');
  }
  return { operation, operand, bytes: [opcode, operand], text: display ? operation + ' ' + display : operation };
}

export function executeEvent(program, memory, signal) {
  if (!Object.hasOwn(PORTS, signal)) throw new Error('Unknown input signal.');
  const nextMemory = memory.slice();
  const trace = [];
  let pc = 0;
  let accumulator = 0;

  for (let index = 0; index < LIMITS.eventSteps; index += 1) {
    const address = pc;
    let instruction;
    try {
      instruction = decode(program.bytes, address);
    } catch (error) {
      return { memory, trace, error: error.message };
    }
    const { operation, operand } = instruction;
    const before = accumulator;
    let write;
    let taken;
    pc += 2;

    switch (operation) {
      case 'LDI': accumulator = operand; break;
      case 'ADDI': accumulator = (accumulator + operand) & 0xff; break;
      case 'XORI': accumulator ^= operand; break;
      case 'LOAD': accumulator = nextMemory[operand]; break;
      case 'STORE':
        write = { address: operand, before: nextMemory[operand], after: accumulator };
        nextMemory[operand] = accumulator;
        break;
      case 'SENSE': accumulator = Number(operand === PORTS[signal]); break;
      case 'JNZ':
        taken = accumulator !== 0;
        if (taken) pc = operand;
        break;
      case 'JMP': pc = operand; break;
    }
    trace.push({
      address, sourceLine: program.lines[address / 2], nextPc: pc,
      bytes: instruction.bytes, text: instruction.text,
      before, accumulator, write, taken,
    });

    if (operation === 'HALT') {
      if (nextMemory[ADDRESSES.HUNGER] > 3 || nextMemory[ADDRESSES.MOOD] > MOOD.asleep) {
        return { memory, trace, error: 'HALT found invalid pet state. Hunger must be 0–3 and mood 0–2.' };
      }
      return { memory: nextMemory, trace, error: null };
    }
  }
  return { memory, trace, error: 'Event exceeded 64 instructions without reaching HALT.' };
}
