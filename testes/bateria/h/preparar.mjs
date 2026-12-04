// @arquivo  preparar.mjs: gera os segredos SÓ DE TESTE, fora do repositório.
// @tipo     teste
// @usa      node:crypto
// @usado-por montar-ambiente.sh
// Gera os segredos SÓ DE TESTE (ficam fora do repositório): chave do JWT, chave "anon", chaves de push e segredo da fila.
import crypto from 'node:crypto';
import fs from 'node:fs';
const arq = process.argv[2];
if (fs.existsSync(arq)) { console.log('já existe'); process.exit(0); }
const seg = crypto.randomBytes(32).toString('hex');
const b = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const jwt = (p) => { const h = b({ alg: 'HS256', typ: 'JWT' }), c = b(p); return `${h}.${c}.${crypto.createHmac('sha256', seg).update(`${h}.${c}`).digest('base64url')}`; };
const agora = Math.floor(Date.now() / 1000);
const k = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const a = k.publicKey.export({ format: 'jwk' }), d = k.privateKey.export({ format: 'jwk' });
const linhas = {
  JWT_SECRET: seg,
  ANON_KEY: jwt({ iss: 'ponte-teste', ref: 'local', role: 'anon', iat: agora, exp: agora + 10 * 365 * 86400 }),
  SERVICE_KEY: jwt({ iss: 'ponte-teste', ref: 'local', role: 'service_role', iat: agora, exp: agora + 10 * 365 * 86400 }),
  VAPID_PUBLIC_KEY: Buffer.concat([Buffer.from([4]), Buffer.from(a.x, 'base64url'), Buffer.from(a.y, 'base64url')]).toString('base64url'),
  VAPID_PRIVATE_KEY: d.d,
  PUSH_SEGREDO: crypto.randomBytes(24).toString('hex'),
};
fs.writeFileSync(arq, Object.entries(linhas).map(([k2, v]) => `export ${k2}=${v}`).join('\n') + '\n', { mode: 0o600 });
console.log('segredos de teste gerados: ' + Object.keys(linhas).join(', '));
