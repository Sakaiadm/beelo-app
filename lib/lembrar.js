// @arquivo  lembrar.js: lê o que o app "lembra" deste aparelho (última visão, pessoa, período, aba), sem banco.
// @tipo     regra
// @usa      cookies "lembra_*" (gravados por components/Lembrar.js)
// @usado-por app/(app)/agenda/page.js, app/(app)/relatorios/page.js, app/(app)/hoje/page.js, app/(app)/desafios/premios/page.js
// @decisao  04/12 Thomas (N9 a N12 da análise de navegação): o app lembra a última escolha de cada tela neste aparelho. Só vale ao ENTRAR na tela
//           (sem parâmetros na rota); escolhas feitas dentro da tela continuam mandando. Sem SQL.
// @cuidado  é só conveniência: o valor lembrado SEMPRE é conferido contra o que a pessoa pode ver (pessoa que saiu do grupo é ignorada).
import { cookies } from 'next/headers';

export async function lembrado(nome) {
  try {
    const v = (await cookies()).get('lembra_' + nome)?.value || '';
    return v.includes('%') ? decodeURIComponent(v) : v;
  } catch { return ''; }
}
