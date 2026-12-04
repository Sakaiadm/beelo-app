// @arquivo  push-falso.mjs: serviço de aviso de celular FALSO (só local): guarda o que o app mandaria.
// @tipo     teste
// @usa      $W/cert (certificado de teste)
// @usado-por h/srv.sh
// Serviço de push FALSO (HTTPS, só local): guarda o que o app mandaria para o celular, para o teste decifrar e conferir.
// /push/<id> responde 201; /morto/<id> responde 410 (aparelho que não existe mais); /erro/<id> responde 500.
import https from 'node:https';
import fs from 'node:fs';
const W = process.env.W || '/var/tmp/beelo-teste';
const ARQ = `${W}/run/push/recebidos.jsonl`;
https.createServer({ key: fs.readFileSync(`${W}/cert/push.key`), cert: fs.readFileSync(`${W}/cert/push.crt`) }, async (req, res) => {
  const p = []; for await (const c of req) p.push(c);
  const corpo = Buffer.concat(p);
  const st = req.url.startsWith('/morto/') ? 410 : req.url.startsWith('/erro/') ? 500 : 201;
  fs.appendFileSync(ARQ, JSON.stringify({ t: new Date().toISOString(), url: req.url, metodo: req.method, st, cab: { ttl: req.headers.ttl, urgency: req.headers.urgency, enc: req.headers['content-encoding'], aut: (req.headers.authorization || '').slice(0, 12) }, corpo: corpo.toString('base64') }) + '\n');
  res.writeHead(st); res.end();
}).listen(8443, '127.0.0.1', () => console.log('push falso pronto em https://127.0.0.1:8443'));
