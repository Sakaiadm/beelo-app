// @arquivo  conferir-nomes.config.mjs: regra única do conferidor de nomes (nome usado sem existir).
// @tipo     teste
// @usa      eslint (vem do ambiente; não é dependência do app)
// @usado-por conferir-nomes.sh
// @cuidado  A lista abaixo são os nomes que o navegador e o Node já trazem prontos e que o app usa. Apareceu um nome novo
//           de verdade (ex.: uma API nova do navegador)? Acrescente aqui. Não acrescente nome de variável do app.
const PRONTOS = ['window', 'document', 'navigator', 'location', 'self', 'console', 'process', 'fetch', 'caches', 'crypto', 'performance',
  'localStorage', 'sessionStorage', 'matchMedia', 'getComputedStyle', 'requestAnimationFrame', 'createImageBitmap', 'atob',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'innerWidth', 'innerHeight', 'scrollX', 'scrollY', 'devicePixelRatio',
  'URL', 'URLSearchParams', 'FormData', 'Headers', 'Request', 'Response', 'Blob', 'Image', 'Event', 'CustomEvent', 'Notification', 'CSS'];
export default [{
  files: ['**/*.js', '**/*.mjs'],
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } }, globals: Object.fromEntries(PRONTOS.map((n) => [n, 'readonly'])) },
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  // O código tem comentários "eslint-disable ... react-hooks/exhaustive-deps": a regra precisa existir (vazia) para não dar erro aqui.
  plugins: { 'react-hooks': { rules: { 'exhaustive-deps': { create: () => ({}) } } } },
  rules: { 'no-undef': 'error' },
}];
