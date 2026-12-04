// @arquivo   DesafiosTopo.js: topo das telas de Desafios: título, botão "+ Desafio" (Pai/Mãe) e abas.
// @tipo      componente
// @usa       components/Icone, lib/layout (layout novo ou atual)
// @usado-por app/(app)/desafios/page.js, mural/page.js, premios/page.js, cofrinho/page.js
// @cuidado   @decisao 25/11 Thomas (opção A): Pai/Mãe NÃO têm setinha de voltar (Desafios é painel principal, a navegação é pelo menu de baixo).
//            @decisao 28/11 Thomas: quem não é responsável também ganha o troféu "Desafios" no menu de baixo, então sem setinha.
//            Abas: Pai/Mãe = Desafios | Mural | Vitrine; filho = Desafios | Mural | Desejos | Cofrinho (criança) ou Cofre (adolescente).
import Link from 'next/link';
import Icone from './Icone';
import { layoutEscolhido } from '@/lib/layout';

// ativo: 0 primeira aba, 1 Mural, 2 terceira aba (Vitrine ou Desejos), 3 Cofrinho/Cofre. acao: botão do alto à direita (ex.: + Desejo).
export default async function DesafiosTopo({ gestor, perfil, ativo = 0, acao = null }) {
  const abas = gestor
    ? [['Desafios', '/desafios'], ['Mural', '/desafios/mural'], ['Vitrine', '/desafios/premios']]
    : [['Desafios', '/desafios'], ['Mural', '/desafios/mural'], ...(perfil === 'c' || perfil === 'a' ? [['Desejos', '/desafios/desejos'], [perfil === 'c' ? 'Cofrinho' : 'Cofre', '/desafios/cofrinho']] : [])];
  const titulo = <h1 className="titulo titulo-beta" style={{ margin: 0 }}>Desafios <span className="selo-beta">beta</span></h1>;
  // @decisao 03/12 Thomas aprovou a tela 4 da prévia das 23 telas: título e abas num cabeçalho azul, abas em pasta.
  // O conteúdo da tela continua onde estava: o CSS (.hd4 em app/globals.css) transforma o <main> no corpo branco do cartão.
  // @cuidado o layout Atual (cookie do administrador, lib/layout.js) continua no desenho antigo, logo abaixo.
  if ((await layoutEscolhido()) === 'novo') return (
    <div className="hd4 atn2 agn">
      <div className="hd2">
        <div className="l3">
          <h1>Desafios</h1><span className="selo-beta">beta</span>
          {gestor && <Link prefetch={false} className="btn" href="/desafios/novo"><Icone nome="mais" tam={18} />Desafio</Link>}
          {acao}
        </div>
        {abas.length > 1 && (
          <div className="tabs2" role="tablist" aria-label="Desafios">
            {abas.map(([t, href], i) => <Link key={href} prefetch={false} role="tab" aria-selected={i === ativo} href={href} className={i === ativo ? 'on' : ''}>{t}</Link>)}
          </div>
        )}
      </div>
    </div>
  );
  return (
    <>
      <div className="cab-agenda" style={{ marginBottom: 12 }}>
        <div className="tit">{titulo}</div>
        {gestor && <Link prefetch={false} className="btn" href="/desafios/novo"><Icone nome="mais" tam={18} cor="#fff" />Desafio</Link>}
        {acao}
      </div>
      {abas.length > 1 && (
        <div className="seg" role="tablist" aria-label="Desafios">
          {abas.map(([t, href], i) => <Link key={href} prefetch={false} href={href} className={i === ativo ? 'on' : ''} aria-current={i === ativo ? 'page' : undefined}>{t}</Link>)}
        </div>
      )}
    </>
  );
}
