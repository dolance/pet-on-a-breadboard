import {
  ADDRESSES, DEFAULT_WIRES, MOOD, assemble, bits, decode, executeEvent, hex,
  initialMemory, routeSignal,
} from './machine.js';
import { STARTER } from './starter.js';
import { drawPet, drawWires } from './art.js';

const byId = (id) => document.getElementById(id);
const source = byId('source');
const brain = byId('brain');
const labels = { feed: 'Feed', nap: 'Nap', tick: 'Tick' };
const moods = Object.keys(MOOD);
const reactions = {
  asleep: 'Crumb curls up and dozes off.',
  angry: 'Crumb is deeply offended.',
  calm: 'Crumb is minding its business.',
};

let memory = initialMemory();
let routes = { ...DEFAULT_WIRES };
let program;
let draft = false;
let lastButton;
let feedback = 'Crumb is asleep and hungry.';

function addRow(table, values) {
  const row = table.insertRow();
  for (const value of values) row.insertCell().textContent = value;
  return row;
}

function updateLineNumbers() {
  byId('line-numbers').textContent = source.value.split('\n')
    .map((_, index) => String(index + 1).padStart(2, '0')).join('\n');
  byId('line-numbers').scrollTop = source.scrollTop;
}

function refreshPet(ate = false) {
  const mood = moods[memory[ADDRESSES.MOOD]];
  const hunger = memory[ADDRESSES.HUNGER];
  byId('mood').textContent = mood[0].toUpperCase() + mood.slice(1);
  byId('mood').dataset.mood = mood;
  byId('stage').dataset.mood = mood;
  byId('hunger').value = hunger;
  byId('hunger-value').textContent = hunger + ' / 3';
  byId('hunger-bits').textContent = bits(hunger);
  byId('mood-bits').textContent = bits(memory[ADDRESSES.MOOD]);
  byId('reaction').textContent = feedback;
  drawPet(byId('pet-art'), mood, ate);
  drawWires(byId('wiring-art'), routes, lastButton);
}

function refreshControls() {
  for (const button of document.querySelectorAll('[data-input]')) {
    button.disabled = draft || !program;
  }
}

function displayProgram() {
  const table = byId('program');
  table.replaceChildren();
  for (let pc = 0; pc < program.bytes.length; pc += 2) {
    const instruction = decode(program.bytes, pc);
    addRow(table, [
      hex(pc), instruction.bytes.map(hex).join(' '), instruction.text, program.lines[pc / 2],
    ]);
  }
}

function displayTrace(button, signal, result) {
  const table = byId('trace');
  const frame = byId('trace-frame');
  const description = byId('trace-description');
  table.replaceChildren();
  frame.hidden = !result?.trace.length;
  description.classList.toggle('error', Boolean(result?.error));
  if (!result) {
    description.textContent = 'Press a pet button to see its execution trace.';
    return;
  }

  const status = result.error ? 'Rolled back. ' + result.error : 'HALT committed the event.';
  description.textContent = labels[button] + ' → ' + signal + ' · ' + status;
  for (const [index, step] of result.trace.entries()) {
    const write = step.write
      ? '[' + hex(step.write.address) + '] ' + hex(step.write.before) + ' → ' + hex(step.write.after)
      : '—';
    const branch = step.taken === undefined ? '' : (step.taken ? ' · taken' : ' · skipped');
    const row = addRow(table, [
      index + 1, step.sourceLine ?? '—', hex(step.address), step.bytes.map(hex).join(' '),
      step.text + branch, hex(step.accumulator), hex(step.nextPc), write,
    ]);
    row.classList.toggle('write', Boolean(step.write));
  }
  frame.scrollTop = 0;
}

function resetPet() {
  memory = initialMemory();
  lastButton = undefined;
  feedback = 'Crumb is asleep and hungry.';
  byId('event-log').textContent = 'Try Feed, then check where the signal went.';
  displayTrace();
  refreshPet();
}

function compile() {
  const status = byId('assembly-status');
  let assembled;
  try {
    assembled = assemble(source.value);
  } catch (error) {
    draft = true;
    status.classList.add('error');
    status.textContent = error.message;
    refreshControls();
    return;
  }
  program = assembled;
  draft = false;
  status.classList.remove('error');
  status.textContent = 'Assembled ' + program.bytes.length + ' bytes. Crumb is ready.';
  displayProgram();
  resetPet();
  refreshControls();
}

function play(button) {
  const signal = routeSignal(button, routes);
  const oldHunger = memory[ADDRESSES.HUNGER];
  const oldMood = memory[ADDRESSES.MOOD];
  const result = executeEvent(program, memory, signal);
  lastButton = button;
  memory = result.memory;
  const hunger = memory[ADDRESSES.HUNGER];
  const mood = moods[memory[ADDRESSES.MOOD]];
  const ate = hunger < oldHunger && mood === 'calm';
  if (result.error) feedback = 'Crumb is waiting for a working program.';
  else if (ate) feedback = 'Crumb chews. All is forgiven.';
  else if (hunger > oldHunger) feedback = 'Crumb is getting hungrier.';
  else feedback = reactions[mood];

  const changes = [];
  if (hunger !== oldHunger) changes.push('hunger ' + bits(oldHunger) + ' → ' + bits(hunger));
  if (memory[ADDRESSES.MOOD] !== oldMood) {
    changes.push('mood ' + bits(oldMood) + ' → ' + bits(memory[ADDRESSES.MOOD]));
  }
  const resultText = result.error || (changes.length ? changes.join(', ') + '.' : 'No pet state changed.');
  byId('event-log').textContent = labels[button] + ' → ' + signal + ' · ' + resultText;
  displayTrace(button, signal, result);
  refreshPet(ate);
}

for (const button of document.querySelectorAll('[data-input]')) {
  button.addEventListener('click', () => play(button.dataset.input));
}

for (const button of ['feed', 'nap']) {
  byId(button + '-route').addEventListener('change', (event) => {
    routes[button] = event.target.value;
    lastButton = undefined;
    drawWires(byId('wiring-art'), routes);
    byId('event-log').textContent = labels[button] + ' is now wired to ' + routes[button] + '.';
  });
}

byId('reset').addEventListener('click', () => {
  routes = { ...DEFAULT_WIRES };
  byId('feed-route').value = routes.feed;
  byId('nap-route').value = routes.nap;
  resetPet();
});

byId('inspect').addEventListener('click', () => {
  brain.open = true;
  brain.scrollIntoView({ block: 'start' });
  brain.querySelector('summary').focus({ preventScroll: true });
});

source.addEventListener('input', () => {
  draft = true;
  updateLineNumbers();
  byId('assembly-status').classList.remove('error');
  byId('assembly-status').textContent = 'Source changed. Assemble to try it.';
  refreshControls();
});
source.addEventListener('scroll', () => { byId('line-numbers').scrollTop = source.scrollTop; });
byId('assemble').addEventListener('click', compile);

function loadStarter() {
  source.value = STARTER;
  source.scrollTop = 0;
  updateLineNumbers();
  compile();
}
byId('starter').addEventListener('click', loadStarter);
loadStarter();
