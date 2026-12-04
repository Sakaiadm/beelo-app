// @arquivo  push.mjs: chaves de um "aparelho" de teste e decifrador do aviso de celular.
// @tipo     teste
// @usa      node:crypto
// @usado-por h/e2e-05b-push.mjs, h/e2e-06-cheguei.mjs
// Chaves de um "aparelho" de teste e decifrador do push (RFC 8291, aes128gcm), para ler o que o app mandou.
import crypto from 'node:crypto';
export function novoAparelho(id, tipo = 'push') {
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { id, endpoint: `https://127.0.0.1:8443/${tipo}/${id}`, p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url'), priv: ecdh.getPrivateKey().toString('base64url') };
}
export function decifrar(corpoB64, ap) {
  const b = Buffer.from(corpoB64, 'base64');
  const salt = b.subarray(0, 16), idlen = b[20], asPub = b.subarray(21, 21 + idlen), cifra = b.subarray(21 + idlen);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(Buffer.from(ap.priv, 'base64url'));
  const uaPub = ecdh.getPublicKey(), segredo = ecdh.computeSecret(asPub);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', segredo, Buffer.from(ap.auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(cifra.subarray(cifra.length - 16));
  let claro = Buffer.concat([d.update(cifra.subarray(0, cifra.length - 16)), d.final()]);
  let fim = claro.length - 1; while (fim >= 0 && claro[fim] === 0) fim--;
  return claro.subarray(0, fim).toString('utf8'); // tira o delimitador 0x02 e o enchimento
}
