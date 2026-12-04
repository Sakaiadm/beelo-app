// @arquivo  page.js: menu de Cadastros: pessoas, famílias e grupos (categorias não são mais cadastradas: vêm prontas).
// @tipo     tela
// @usa      app/(app)/config/contas, rpc ra_admin_familias, lib/sessao, lib/layout, components/Icone, components/GuiaChave, components/DesafiosChave, components/LayoutChave
// @usado-por Next.js (rota /config)
import Link from 'next/link';
import { exigirGestor } from '@/lib/sessao';
import Icone from '@/components/Icone';
import GuiaChave from '@/components/GuiaChave';
import DesafiosChave from '@/components/DesafiosChave';
import LayoutChave from '@/components/LayoutChave';
import { layoutEscolhido } from '@/lib/layout';

export const dynamic = 'force-dynamic';

// @decisao 03/12 Thomas (tela 6 da prévia aprovada): linhas com ícone em quadradinho colorido (cor = az, vd ou mel, as cores das etiquetas).
// @decisao 04/12 Thomas (N24): `mais` põe um botão "+ Pessoa" na própria linha (vai direto ao formulário, 2 toques em vez de 3).
function Item({ href, icone, titulo, sub, cor = '', mais = null }) {
  if (mais) return (
    <div className="cartao-l duplo">
      <Link prefetch={false} href={href} className="principal">
        <span className={`icone-cad ${cor}`}><Icone nome={icone} tam={22} /></span>
        <span className="corpo"><b>{titulo}</b><small className="peq-cinza">{sub}</small></span>
      </Link>
      <Link prefetch={false} href={mais.href} className="mais-redondo" aria-label={`Cadastrar ${mais.txt.toLowerCase()}`} title={`Cadastrar ${mais.txt.toLowerCase()}`}><Icone nome="mais" tam={20} /></Link>
      <span className="seta" aria-hidden="true">›</span>
    </div>
  );
  return (
    <Link prefetch={false} href={href} className="cartao-l">
      <span className={`icone-cad ${cor}`}><Icone nome={icone} tam={22} /></span>
      <span className="corpo"><b>{titulo}</b><small className="peq-cinza">{sub}</small></span>
      <span className="seta" aria-hidden="true">›</span>
    </Link>
  );
}

export default async function Config({ searchParams }) {
  const { supabase, membros, familia, superAdmin } = await exigirGestor();
  const sp = await searchParams;
  const [adm] = await Promise.all([
    superAdmin ? supabase.rpc('ra_admin_familias') : Promise.resolve({ data: null }),
  ]);
  // @rpc ra_relatos_lista (SQL 0033): só o administrador geral. Sem o SQL, volta vazio e segue.
  const nRel = superAdmin ? ((await supabase.rpc('ra_relatos_lista')).data || []).filter((r) => r.status === 'novo').length : 0;
  const n = membros.length;
  const layout = superAdmin ? await layoutEscolhido() : 'novo';
  return (
    <main className="estreito">
      <div className="cab"><div><h1 className="titulo">Cadastros</h1></div></div>
      {sp?.nova && <div className="aviso ok" role="status">Família criada. Agora cadastre as pessoas.</div>}
      {superAdmin
        ? <Item href="/config/familias" icone="familia" titulo="Grupos" sub={`${adm.data?.length ?? 0} grupos · só você vê`} mais={{ href: '/config/familias/nova', txt: 'Grupo' }} />
        : <Item href={`/config/familias/${familia.id}`} icone="familia" titulo="Meu grupo" sub={familia.nome} />}
      <Item href="/config/pessoas" icone="pessoa" cor="vd" titulo="Pessoas" sub={`${n} ${n === 1 ? 'pessoa' : 'pessoas'}`} mais={{ href: '/config/pessoas/nova', txt: 'Pessoa' }} />
      {superAdmin && <Item href="/config/relatos" icone="fala" cor="mel" titulo="Relatos dos testadores" sub={nRel ? `${nRel} ${nRel === 1 ? 'novo' : 'novos'}` : 'nenhum novo'} />}
      {superAdmin && <Item href="/config/contas" icone="sair" titulo="Contas para alternar (teste)" sub="Troque de usuário com 2 toques · só você vê" />}
      {superAdmin && <GuiaChave familiaId={familia.id} ligado={familia.guia_mel === true} />}
      {/* @decisao 30/11 Thomas: chave dos Desafios à mão (antes só nos Ajustes dos desafios). */}
      {superAdmin && <DesafiosChave ligado={familia.desafios_beta === true} />}
      {/* @decisao 02/12 Thomas: seletor do layout novo por etapas (só administrador geral; ver lib/layout.js). */}
      {superAdmin && <LayoutChave atual={layout} />}
    </main>
  );
}
