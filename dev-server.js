// Server statico minimo per provare l'app in locale: node dev-server.js  →  http://localhost:8080
// In produzione l'app è statica (cartella public/) e i dati stanno su Supabase.
const http = require('http'), fs = require('fs'), path = require('path');
const RADICE = path.resolve(process.argv[2] || path.join(__dirname, 'public'));
const PORTA = Number(process.env.PORT) || 8080;
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(RADICE, url.endsWith('/') ? url + 'index.html' : url);
  if (!file.startsWith(RADICE)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, dati) => {
    if (err) { res.writeHead(404); return res.end('Non trovato'); }
    res.writeHead(200, { 'Content-Type': TIPI[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(dati);
  });
}).listen(PORTA, () => console.log(`Lavagna Cantieri: http://localhost:${PORTA}`));
