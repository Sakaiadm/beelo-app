// @arquivo  proxy-teste.mjs: proxy na frente do app, para imitar o servidor de verdade (resposta inteira ou aos pedaços).
// @tipo     teste
// @usa      node:http
// @usado-por h/srv.sh
// Proxy de teste na frente do app, para imitar o servidor de verdade (nginx junta a resposta inteira; caddy repassa aos pedaços).
// Uso: node proxy-teste.mjs <porta> <modo>   modo = juntar | repassar | fatiar:<ms>
import http from 'node:http';
import zlib from 'node:zlib';
const [porta, modo = 'juntar'] = process.argv.slice(2);
http.createServer((req, res) => {
  const cab = { ...req.headers, 'x-forwarded-for': '127.0.0.1', 'x-forwarded-proto': 'http' };
  const up = http.request({ host: '127.0.0.1', port: 3100, method: req.method, path: req.url, headers: cab }, (r) => {
    if (modo === 'repassar') { res.writeHead(r.statusCode, r.headers); r.on('data', (d) => res.write(d)); r.on('end', () => res.end()); return; }
    const partes = []; r.on('data', (d) => partes.push(d));
    r.on('end', async () => {
      const corpo = Buffer.concat(partes);
      const h = { ...r.headers }; delete h['transfer-encoding']; h['content-length'] = corpo.length;
      res.writeHead(r.statusCode, h);
      if (modo.startsWith('fatiar')) {
        const ms = Number(modo.split(':')[1] || 30); const n = 4; const t = Math.ceil(corpo.length / n) || 1;
        for (let i = 0; i < corpo.length; i += t) { res.write(corpo.subarray(i, i + t)); await new Promise((ok) => setTimeout(ok, ms)); }
        res.end();
      } else res.end(corpo);
    });
  });
  up.on('error', () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(Number(porta), '127.0.0.1', () => console.log('proxy', porta, modo));
