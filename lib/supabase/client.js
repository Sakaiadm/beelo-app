'use client';
// @arquivo  client.js: cliente do Supabase para o navegador (uma só instância), carregado só quando alguém precisa.
// @tipo     infra
// @usado-por components/Foto.js, components/Reportar.js, components/FamiliaEditor.js, components/AvatarUpload.js, lib/contas.js, app/login/page.js
// @decisao  04/12 (desempenho): a biblioteca do Supabase (cerca de 70 kB compactados) entrava no primeiro carregamento de
//           toda tela. Agora ela é baixada à parte, depois que a tela já apareceu (ou na hora de enviar uma foto).
// @cuidado  supabaseBrowser() devolve uma promessa: use sempre `(await supabaseBrowser())`.
let cliente;
export function supabaseBrowser() {
  cliente ??= import('@supabase/ssr').then(({ createBrowserClient }) => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
  return cliente;
}
