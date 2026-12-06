const petRows = [
  '....##.....##....',
  '...####...####...',
  '..##..#####..##..',
  '..#+++++++++++#..',
  '.#+++++++++++++#.',
  '.#+++++++++++++#.',
  '.#+++++++++++++#.',
  '.#+++++++++++++#.',
  '.#+++++++++++++#.',
  '..#+++++++++++#..',
  '..##+++++++++##..',
  '...#+++++++++#...',
  '...##++###++##...',
  '....####.####....',
];

const poses = {
  calm: { fur: '#ffc665', cheek: '#ec804c' },
  angry: { fur: '#ff9a89', cheek: '#e36473' },
  asleep: { fur: '#c3a6ec', cheek: '#a887d0' },
};
const ink = '#30243e';

export function drawPet(canvas, mood, ate) {
  const context = canvas.getContext('2d');
  const pose = poses[mood];
  const size = 9;
  const x = 84;
  const y = 50;
  const pixel = (col, row, color, width = 1, height = 1) => {
    context.fillStyle = color;
    context.fillRect(x + col * size, y + row * size, width * size, height * size);
  };

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#40283d28';
  context.beginPath();
  context.ellipse(160, 180, 70, 10, 0, 0, Math.PI * 2);
  context.fill();

  petRows.forEach((row, rowIndex) => {
    [...row].forEach((cell, colIndex) => {
      if (cell !== '.') pixel(colIndex, rowIndex, cell === '#' ? ink : pose.fur);
    });
  });
  pixel(4, 8, pose.cheek, 2);
  pixel(11, 8, pose.cheek, 2);

  if (mood === 'asleep') {
    pixel(5, 7, ink, 2);
    pixel(10, 7, ink, 2);
    pixel(8, 9, ink);
    context.fillStyle = '#674797';
    context.font = 'bold 20px monospace';
    context.fillText('z', 234, 64);
    context.fillText('Z', 251, 46);
  } else if (mood === 'angry') {
    pixel(5, 5, ink);
    pixel(6, 6, ink);
    pixel(11, 5, ink);
    pixel(10, 6, ink);
    pixel(5, 7, ink, 2);
    pixel(10, 7, ink, 2);
    pixel(7, 9, ink, 3);
    context.strokeStyle = '#a83e56';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(245, 44);
    context.lineTo(254, 35);
    context.moveTo(248, 52);
    context.lineTo(259, 52);
    context.stroke();
  } else {
    pixel(5, 6, ink, 1, 2);
    pixel(11, 6, ink, 1, 2);
    if (ate) {
      pixel(7, 8, ink, 3, 2);
      pixel(8, 9, '#f69391');
      context.fillStyle = '#b95540';
      context.fillRect(247, 121, 5, 5);
      context.fillRect(239, 132, 5, 5);
    } else {
      pixel(7, 8, ink);
      pixel(9, 8, ink);
      pixel(8, 9, ink);
    }
  }
  canvas.setAttribute('aria-label', 'Pixel pet, ' + mood + (ate ? ', chewing' : ''));
}

const outputRows = { feed: 65, nap: 159 };
const inputRows = { EAT: 45, NAP: 112, ALARM: 179 };
const wireColors = { feed: '#ad5d16', nap: '#12665e' };
const outputX = 69;
const inputX = 443;

export function drawWires(canvas, routes, lastButton) {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (const y of Object.values(inputRows)) {
    context.beginPath();
    context.arc(inputX, y, 6, 0, Math.PI * 2);
    context.fillStyle = '#dcc5a4';
    context.fill();
  }
  for (const [button, end] of Object.entries(routes)) {
    const from = outputRows[button];
    const to = inputRows[end];
    context.beginPath();
    context.moveTo(outputX, from);
    context.bezierCurveTo(220, from, 285, to, inputX, to);
    context.strokeStyle = '#fff9e7';
    context.lineWidth = 12;
    context.stroke();
    context.strokeStyle = wireColors[button];
    context.lineWidth = lastButton === button ? 7 : 4;
    context.stroke();
    for (const [x, y] of [[outputX, from], [inputX, to]]) {
      context.beginPath();
      context.arc(x, y, 6, 0, Math.PI * 2);
      context.fillStyle = wireColors[button];
      context.fill();
    }
  }

  canvas.setAttribute('aria-label',
    'Feed is wired to ' + routes.feed + '. Nap is wired to ' + routes.nap + '.');
}
