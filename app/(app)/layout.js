// @arquivo  layout.js: moldura de todas as telas com login: topo, menu de baixo, avisos, lâmpada de dicas e conexão.
// @tipo     tela
// @usa      components/ChaveLinha, lib/jeito, lib/sessao, lib/papeis, components/Icone, components/MenuUsuario, components/Menu, components/Avatar, components/Selo, lib/avatar, components/Progresso, components/LembrarInicio, components/AvisosDono, components/Conexao, components/Festa, components/LampadaBtn, components/EscFecha, lib/util, lib/aceite
// @cuidado  toda tela passa por aqui: exigirMembro() (lib/sessao.js) decide quem entra e o que o menu mostra.
import ChaveLinha from '@/components/ChaveLinha';
import { visaoCrianca, jeitoDe } from '@/lib/jeito';
import { exigirMembro } from '@/lib/sessao';
import { acesso, nomeFuncao } from '@/lib/papeis';
import Link from 'next/link';
import Icone from '@/components/Icone';
import MenuUsuario from '@/components/MenuUsuario';
import Menu from '@/components/Menu';
import Avatar from '@/components/Avatar';
import Selo from '@/components/Selo';
import { urlsAvatares } from '@/lib/avatar';
import { Suspense } from 'react';
import Progresso from '@/components/Progresso';
import LembrarInicio from '@/components/LembrarInicio';
import AvisosDono from '@/components/AvisosDono';
import Conexao from '@/components/Conexao';
import Festa from '@/components/Festa';
import LampadaBtn from '@/components/LampadaBtn';
import { hojeISO } from '@/lib/util';
import { redirect } from 'next/navigation';
import { pendencias } from '@/lib/aceite';
import GuiaMel from '@/components/GuiaMel';
import { publicoDe, jeitoGuia } from '@/lib/guia';
import ContasGancho from '@/components/ContasGancho';
import { desafiosLigados } from '@/lib/desafiosDados';
import { layoutNovo } from '@/lib/layout';
import EscFecha from '@/components/EscFecha';

export default async function AppLayout({ children }) {
  const { supabase, eu, naoLidas, gestor, superAdmin, familia, membros } = await exigirMembro();
  // Termos e Privacidade ainda não aceitos nesta versão (ou criança do grupo sem autorização do responsável).
  if (pendencias(eu, membros, gestor).algum) redirect('/aceite');
  // Pai e Mãe: sempre (é lá que ligam para cada pessoa). Outro/supervisor: só com o tempo de tela ligado. Acompanhado: nunca (lança pela tarefa em Hoje, 30/11).
  // @decisao 30/11 Thomas: sem ícone Tela na barra de baixo para ninguém. A tela do Combinado abre por Nova tarefa > Tela (Responsável e quem tem a chave "Lança o tempo combinado").
  const urls = await urlsAvatares(supabase, [eu.avatar]);
  const a = acesso(eu);
  // Responsáveis: Painel, Agenda, Desafios, Tela, Relatórios (penúltimo) e Cadastros (sempre o último, à direita).
  // @decisao ordem pedida pelo Thomas em 26/11; os menus de quem não é responsável não mudam.
  const itens = gestor
    ? [{ href: '/painel', txt: 'Painel', icone: 'painel' }, { href: '/agenda', txt: 'Agenda', icone: 'agenda' },
       { href: '/desafios', txt: 'Desafios', icone: 'trofeu' },
       { href: '/relatorios', txt: 'Relatórios', icone: 'grafico' },
       { href: '/config', txt: 'Cadastros', icone: 'config' }]
    : [...(a.painel ? [{ href: '/painel', txt: 'Painel', icone: 'painel' }] : []), { href: '/hoje', txt: 'Hoje', icone: 'hoje' }, { href: '/agenda', txt: 'Agenda', icone: 'agenda' },
       // @decisao 28/11 Thomas: o troféu "Desafios" também no menu de quem é Acompanhado ou Outro (só com os desafios ligados).
       ...(desafiosLigados(familia) ? [{ href: '/desafios', txt: 'Desafios', icone: 'trofeu' }] : []),
       { href: '/relatorios', txt: a.relatorios ? 'Relatórios' : 'Evolução', icone: 'grafico' }];
  // Guia da Mel (beta, SQL 0024): só aparece com a chave do grupo ligada. Desligada, o app é o de sempre.
  // @banco ra_tarefas (só a contagem, só para o gestor e só com o guia ligado)
  const guiaPublico = familia.guia_mel === true ? publicoDe(eu, gestor) : null;
  let guiaTarefas = false;
  if (guiaPublico === 'gestor') {
    const { count } = await supabase.from('ra_tarefas').select('id', { count: 'exact', head: true }).is('especial', null);
    guiaTarefas = (count || 0) > 0;
  }
  const novo = await layoutNovo(superAdmin);
  const guiaPessoas = membros.some((m) => m.ativo && m.papel !== 'gestor');
  return (
    <>
      <Suspense fallback={null}><Progresso /></Suspense>
      <LembrarInicio caminho={a.painel ? '/painel' : '/hoje'} quem={eu.id} gerado={Date.now()} />
      {/* T7: confere de quem são os avisos no celular deste aparelho (não mostra nada). Fica depois do LembrarInicio, que grava quem está usando. */}
      <AvisosDono eu={eu.id} />
      <header className="topo">
        <div className="topo-in">
          <Link className="marca" href="/"><span className="logo-topo" role="img" aria-label="beelo" /></Link>
          <Menu itens={itens} />
          <LampadaBtn membro={eu.id} hoje={hojeISO()} />
          <Link className="icone-btn manual" href="/ajuda" prefetch={false} aria-label="Ajuda e manual" title="Ajuda e manual">
            <Icone nome="livro" cor="#fff" />
          </Link>
          <Link className="icone-btn sino" href="/notificacoes" aria-label={`Notificações, ${naoLidas} ${naoLidas === 1 ? 'nova' : 'novas'}`}>
            <Icone nome="sino" cor="#fff" />{naoLidas > 0 && <span className="selo">{naoLidas > 99 ? '99+' : naoLidas}</span>}
          </Link>
          <MenuUsuario nome={eu.nome} familia={familia.nome} relato={{ familia: familia.id, membro: eu.id, papel: nomeFuncao(eu) }} eu={{ id: eu.id, nome: eu.nome, papel: eu.papel, cor: eu.cor, rotulo: nomeFuncao(eu) }}>
            <Avatar nome={eu.nome} cor={eu.cor} url={urls[eu.avatar]} avatar={eu.avatar} tam={28} />
          </MenuUsuario>
        </div>
      </header>
      <ContasGancho eu={{ id: eu.id, nome: eu.nome, papel: eu.papel, cor: eu.cor, rotulo: nomeFuncao(eu) }} />
      <Selo n={naoLidas} />
      <Conexao />
      {/* T37: a tecla Esc fecha a folha aberta (não mostra nada). */}
      <EscFecha />
      {/* @decisao 03/12 Thomas aprovou as 23 telas: no layout novo (lib/layout.js) as telas ganham o cartão de cabeçalho azul.
          A classe .lay-novo só liga esse desenho no CSS; o div não ocupa espaço (display: contents). */}
      <div className={`lay${novo ? ' lay-novo' : ''}`}>{children}</div>
      <Festa crianca={!gestor && visaoCrianca(eu)} calmo={!gestor && jeitoDe(eu) === 'calmo'} nome={(eu.nome || '').split(' ')[0]} />
      {guiaPublico && <GuiaMel membro={eu.id} publico={guiaPublico} jeito={jeitoGuia(eu)} familiaId={familia.id} pessoas={guiaPessoas} tarefas={guiaTarefas} />}
      <Menu itens={itens} baixo />
      <ChaveLinha />
    </>
  );
}
