import assert from 'node:assert/strict';
import test from 'node:test';
import { assemble, decode, executeEvent, initialMemory, routeSignal, DEFAULT_WIRES, MOOD } from '../machine.js';
import { STARTER, HEARTY } from '../starter.js';

const starter = assemble(STARTER);
const event = (memory, signal, program = starter) => executeEvent(program, memory, signal);

test('encodes forward labels as byte addresses and maps source lines', () => {
  const program = assemble('# jump test\nJNZ later\nLDI 0x2A\nlater: halt');
  assert.deepEqual([...program.bytes], [6, 4, 1, 42, 8, 0]);
  assert.deepEqual(program.lines, [2, 3, 4]);
  assert.equal(decode(program.bytes, 0).text, 'JNZ 0x04');
  const result = event(initialMemory(), 'EAT', program);
  assert.equal(result.trace[0].taken, false);
  assert.equal(result.trace[1].accumulator, 42);
});

test('reports source lines for syntax, labels, out-of-range operands, and size', () => {
  const errors = [
    ['LDI 1\nJMP missing', /Line 2: Undefined label MISSING/],
    ['JMP end\nend:', /Line 1: Label END has no instruction/],
    ['again: HALT\nagain: HALT', /Line 2: Duplicate label/],
    ['LDI -1', /Line 1: Expected a decimal or hexadecimal byte/],
    ['LDI 256', /Line 1: A byte must be between/],
    ['STORE 0x10', /Line 1: RAM addresses/],
    ['SENSE FEED', /Line 1: SENSE expects/],
    ['HALT 0', /Line 1: HALT takes no operand/],
    ['JNZ eat extra', /Line 1: JNZ requires exactly one operand/],
    ['# nothing', /Line 1: Enter at least one instruction/],
    ['HALT\n'.repeat(65), /Line 65: The program can contain/],
  ];
  for (const [source, expected] of errors) assert.throws(() => assemble(source), expected);
  assert.equal(assemble('HALT\n'.repeat(64)).bytes.length, 128);
});

test('the same Feed button changes behavior after rewiring', () => {
  const alarm = event(initialMemory(), routeSignal('feed', DEFAULT_WIRES));
  assert.equal(alarm.error, null);
  assert.deepEqual([...alarm.memory.slice(0, 2)], [3, MOOD.angry]);
  const eat = event(alarm.memory, routeSignal('feed', { ...DEFAULT_WIRES, feed: 'EAT' }));
  assert.equal(eat.error, null);
  assert.deepEqual([...eat.memory.slice(0, 2)], [2, MOOD.calm]);
  assert.deepEqual(eat.trace.find((step) => step.write).write, { address: 0, before: 3, after: 2 });
  assert.equal(eat.trace[1].taken, true);
  assert.throws(() => routeSignal('feed', { feed: 'TICK' }), /valid signal endpoint/);
});

test('nap and fixed Tick input retain memory and respect hunger bounds', () => {
  let memory = initialMemory();
  assert.equal(event(memory, 'TICK').memory[0], 3);
  for (let count = 0; count < 4; count += 1) memory = event(memory, 'EAT').memory;
  assert.deepEqual([...memory.slice(0, 2)], [0, MOOD.calm]);
  const nap = event(memory, routeSignal('nap', DEFAULT_WIRES));
  assert.deepEqual([...nap.memory.slice(0, 2)], [0, MOOD.asleep]);
  const tick = event(nap.memory, routeSignal('tick', { feed: 'EAT', nap: 'ALARM' }));
  assert.deepEqual([...tick.memory.slice(0, 2)], [1, MOOD.asleep]);
});

test('the presentation edit changes real bytecode and subtracts two safely', () => {
  const program = assemble(HEARTY);
  assert.notDeepEqual(program.bytes, starter.bytes);
  for (const [before, after] of [[3, 1], [2, 0], [1, 0], [0, 0]]) {
    const memory = initialMemory();
    memory[0] = before;
    const result = event(memory, 'EAT', program);
    assert.equal(result.error, null);
    assert.deepEqual([...result.memory.slice(0, 2)], [after, MOOD.calm]);
  }
});

test('the VM executes emitted bytes and resets A and PC each event', () => {
  const program = assemble('ADDI 1\nSTORE 0x0F\nHALT');
  program.bytes[1] = 0xff;
  const first = event(initialMemory(), 'EAT', program);
  assert.equal(first.memory[15], 255);
  const second = event(first.memory, 'TICK', program);
  assert.equal(second.memory[15], 255);
  assert.equal(second.trace[0].address, 0);
  assert.equal(second.trace[0].before, 0);
});

test('an endless loop and invalid pet values discard partial RAM writes', () => {
  const before = initialMemory();
  const loop = event(before, 'EAT', assemble('LDI 1\nSTORE HUNGER\nspin: JMP spin'));
  assert.equal(loop.trace.length, 64);
  assert.match(loop.error, /without reaching HALT/);
  assert.equal(loop.memory, before);
  const invalid = event(before, 'EAT', assemble('LDI 5\nSTORE MOOD\nHALT'));
  assert.match(invalid.error, /invalid pet state/);
  assert.equal(invalid.memory, before);
  assert.deepEqual([...before.slice(0, 2)], [3, MOOD.asleep]);
});

test('malformed bytecode and falling off the end do not commit changes', () => {
  const before = initialMemory();
  const broken = event(before, 'TICK', { bytes: Uint8Array.of(7, 1), lines: [1] });
  assert.match(broken.error, /Invalid branch address/);
  assert.equal(broken.memory, before);
  const truncated = event(before, 'TICK', assemble('LDI 1\nSTORE HUNGER'));
  assert.match(truncated.error, /No instruction at byte address 4/);
  assert.equal(truncated.memory, before);
});
