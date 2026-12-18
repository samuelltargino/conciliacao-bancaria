import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/conciliacao.mjs', ['conciliacao.mjs', 'text/javascript']],
  ['/logo.svg', ['logo.svg', 'image/svg+xml']],
  ['/exemplo.ofx', ['exemplo.ofx', 'text/plain']],
  ['/exemplo.csv', ['exemplo.csv', 'text/csv']],
]);

const port = Number(process.env.PORT ?? 3120);

createServer(async (request, response) => {
  const file = files.get(request.url?.split('?')[0]);
  if (!file || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }

  try {
    const [name, type] = file;
    const body = await readFile(new URL(`./public/${name}`, import.meta.url));
    response.writeHead(200, {
      'Content-Type': `${type}; charset=utf-8`,
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500).end('Erro ao ler o arquivo.');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Conciliação bancária em http://localhost:${port}`);
});
