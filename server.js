import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = {
  '/': ['index.html', 'text/html'],
  '/index.html': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/art.js': ['art.js', 'text/javascript'],
  '/machine.js': ['machine.js', 'text/javascript'],
  '/starter.js': ['starter.js', 'text/javascript'],
};

const port = Number(process.env.PORT ?? 4174);
createServer(async (request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname;
  if (!Object.hasOwn(files, path)) {
    response.writeHead(404).end('Not found');
    return;
  }
  const [name, mime] = files[path];
  try {
    const body = await readFile(new URL(name, import.meta.url));
    response.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' }).end(body);
  } catch {
    response.writeHead(500).end('Unable to load the pet.');
  }
}).listen(port, '127.0.0.1', () => {
  console.log('Pet on a Breadboard · http://127.0.0.1:' + port);
});
