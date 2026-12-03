// @arquivo  layout.js: diz se a tela deve usar o layout NOVO (seletor "Layout do app (teste)" em Cadastros).
// @tipo     regra
// @usa      cookie "layout" (gravado por components/LayoutChave.js)
// @usado-por app/(app)/painel/page.js, app/(app)/agenda/page.js, app/(app)/config/page.js
// @decisao  02/12 Thomas: o layout novo entra por etapas (1 = cartão "Precisa da sua atenção" do Painel). O atual continua até tudo ser aprovado.
// @decisao  03/12 Thomas ("Liberar para todos"): o layout novo (Painel e Agenda) virou o PADRÃO para todas as contas.
// @regra    só o administrador geral pode voltar para o Atual, com o cookie "layout=atual" deste aparelho; para as outras contas o cookie é ignorado. Sem banco, sem SQL.
import { cookies } from 'next/headers';

export async function layoutEscolhido() {
  try { return (await cookies()).get('layout')?.value === 'atual' ? 'atual' : 'novo'; } catch { return 'novo'; }
}

export async function layoutNovo(superAdmin) {
  return superAdmin === true ? (await layoutEscolhido()) === 'novo' : true;
}
