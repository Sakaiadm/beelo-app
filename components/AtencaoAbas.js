'use client';
// @arquivo  AtencaoAbas.js: cartão "Precisa da sua atenção" no layout NOVO (etapa 1): abas Atrasadas | Para conferir | Pessoas e, dentro, uma sanfona por pessoa.
// @tipo     componente
// @usa      app/acoes (conferir, conferirTodas, avaliarJustificativa, lembrarTarefa), components/Icone, components/Avatar, components/CatIcone, lib/atencao (dados prontos), lib/util (horaCurtaDe), classes .atn e .atn2 em app/globals.css
// @usado-por app/(app)/painel/page.js (só quando o seletor "Layout do app (teste)" está em Novo; ver lib/layout.js)
// @decisao  02/12 Thomas: modelo "4 Abas coloridas", variação V2 Sanfona (só uma pessoa aberta por vez). Números de cada pessoa numa coluna à direita,
//           perto da setinha; bandeirinha das prioritárias em vermelho.
// @regra    as ações são as mesmas do layout atual (components/AtencaoPessoas.js): caixinha de conferir grava 4 s depois (dá para desfazer), ✓/✗ só com justificativa esperando, sininho some por 2 h depois de lembrar.
// @decisao  04/12 Thomas (N15): a aba Pessoas mostra o andamento de TODOS hoje ("3 de 5", "Falta: ...", tela de ontem e o botão Lembrar), no lugar do cartão "Hoje" que ficava no fim do Painel.
// @cuidado  o layout atual continua em AtencaoPessoas.js e não pode quebrar: este arquivo não é usado por ele.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icone from '@/components/Icone';
import { horaCurtaDe } from '@/lib/util';
import Avatar from '@/components/Avatar';
import CatIcone from '@/components/CatIcone';
import { conferir, conferirTodas, avaliarJustificativa, lembrarTarefa, lembrarTela } from '@/app/acoes';
import Form from '@/components/Form';

const ESPERA = 4000;
const DUAS_HORAS = 2 * 60 * 60 * 1000;
const I = ({ d }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const D = {
  ok: 'M20 6 9 17l-5-5',
  no: 'M5 5l14 14M19 5 5 19',
  sino: 'M4.5 18h15l-2.2-2.8V10.5a5.3 5.3 0 0 0-10.6 0v4.7zM10 21.5h4',
  relogio: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  agenda: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
};
// @decisao 02/12 Thomas: só o símbolo da bandeirinha fica vermelho (o quadradinho continua cor de mel).
const BANDEIRA = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 21V3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M5 4c3-2 5 2 8 0s4-1 6 0v8c-2-1-3-2-6 0s-5-2-8 0z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);
const CAMERA = (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-label="Tem foto" role="img">
    <path d="M4 8h3l1.5-2h7L17 8h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

export default function AtencaoAbas({ prioritarias = [], pessoas = [], andamento = [], podeConferir = false, avatares = {}, children }) {
  // ═══ SEÇÃO: Estado ═══
  const [aba, setAba] = useState('atr');          // atr | con | pes
  const [aberta, setAberta] = useState(undefined); // pessoa aberta na sanfona; undefined = a primeira; null = nenhuma
  const [linhas, setLinhas] = useState({});
  const [legendas, setLegendas] = useState({});
  const [marcadas, setMarcadas] = useState({});    // oc -> true (ainda pode desfazer) ou 'salva'
  const [msgs, setMsgs] = useState({});
  const [lembrados, setLembrados] = useState({});
  const timers = useRef({});

  const nAtr = pessoas.reduce((s, p) => s + p.atrasadas.length, 0);
  const nCon = pessoas.reduce((s, p) => s + p.concluidas.length, 0);
  // Abre em "Para conferir" quando não há atrasadas.
  useEffect(() => { if (!nAtr && nCon) setAba('con'); else if (!nAtr && !nCon && andamento.length) setAba('pes'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  // Link de fora (KPI "Atrasadas hoje" = #atrasadas): vai para a aba Atrasadas e rola até o cartão.
  useEffect(() => {
    const ir = () => {
      if (decodeURIComponent(window.location.hash.slice(1)) !== 'atrasadas') return;
      setAba('atr'); setAberta(undefined);
      setTimeout(() => document.getElementById('atrasadas')?.scrollIntoView({ block: 'start' }), 50);
    };
    ir();
    window.addEventListener('hashchange', ir);
    return () => window.removeEventListener('hashchange', ir);
  }, []);

  const dizer = (oc, t, erro = false) => setMsgs((m) => ({ ...m, [oc]: t ? { t, erro } : undefined }));
  const alternar = (set) => (k) => set((s) => ({ ...s, [k]: !s[k] }));

  // ═══ SEÇÃO: Ações (iguais às do layout atual) ═══
  const gravar = async (ocs) => {
    const fd = new FormData(); ocs.forEach((o) => fd.append('oc', o));
    const r = await conferirTodas(null, fd);
    if (r?.erro) {
      setMarcadas((m) => { const n = { ...m }; ocs.forEach((o) => delete n[o]); return n; });
      ocs.forEach((o) => dizer(o, r.erro, true));
    } else {
      setMarcadas((m) => { const n = { ...m }; ocs.forEach((o) => { n[o] = 'salva'; }); return n; });
      ocs.forEach((o) => dizer(o, 'Conferida.'));
    }
  };
  // @cuidado a gravação espera 4 s depois da marca; tocar de novo nesse tempo desfaz (o banco não tem "desconferir").
  const marcar = (oc, ligar) => {
    if (marcadas[oc] === 'salva') return;
    if (ligar === undefined) ligar = !marcadas[oc];
    if (ligar) {
      if (marcadas[oc]) return;
      setMarcadas((m) => ({ ...m, [oc]: true }));
      dizer(oc, 'Marcada. Toque de novo para desfazer.');
      timers.current[oc] = setTimeout(() => { delete timers.current[oc]; gravar([oc]); }, ESPERA);
    } else {
      clearTimeout(timers.current[oc]); delete timers.current[oc];
      setMarcadas((m) => { const n = { ...m }; delete n[oc]; return n; });
      dizer(oc, '');
    }
  };
  const chamar = async (oc, acao, campos, feito) => {
    const fd = new FormData(); fd.set('oc', oc); Object.entries(campos).forEach(([k, v]) => fd.set(k, v));
    dizer(oc, 'Enviando…');
    try {
      const r = await acao(null, fd);
      if (r?.erro) dizer(oc, r.erro, true); else dizer(oc, feito);
    } catch { dizer(oc, 'Sem internet. Tente de novo.', true); }
  };
  const lembrar = async (oc) => {
    dizer(oc, 'Enviando…');
    const fd = new FormData(); fd.set('oc', oc);
    try {
      const r = await lembrarTarefa(null, fd);
      if (r?.ok) { setLembrados((l) => ({ ...l, [oc]: new Date().toISOString() })); dizer(oc, ''); } else dizer(oc, r?.erro || 'Não consegui enviar. Tente de novo.', true);
    } catch { dizer(oc, 'Sem internet. Tente de novo.', true); }
  };

  // ═══ SEÇÃO: Linha de tarefa ═══
  // @cuidado Linha é chamada como função (não como <Linha />), para o React não recriar a linha a cada toque.
  const Linha = (r, tipo) => {
    const ab = !!linhas[r.oc];
    const on = !!marcadas[r.oc];
    const quando = lembrados[r.oc] || r.lembrado;
    const recente = quando && Date.now() - new Date(quando).getTime() < DUAS_HORAS;
    const botoes = [];
    if (tipo === 'verm' && r.podeAvaliar) botoes.push({ c: 'ok', n: 'Aceitar', d: D.ok, f: () => chamar(r.oc, avaliarJustificativa, { aceitar: '1' }, 'Justificativa aceita.') }, { c: 'no', n: 'Negar', d: D.no, f: () => chamar(r.oc, avaliarJustificativa, { aceitar: '0' }, 'Justificativa negada.') });
    if (tipo !== 'verd' && r.podeLembrar && !recente) botoes.push({ c: 'sn', n: 'Lembrar', d: D.sino, f: () => lembrar(r.oc) });
    if (tipo === 'verd' && r.podeConferir) botoes.push({ c: 'ok', n: 'Conferir', d: D.ok, f: () => marcar(r.oc, true) }, { c: 'no', n: 'Refazer', d: D.no, f: () => chamar(r.oc, conferir, { valor: 'refazer' }, 'Pedido para refazer enviado.') });
    // Na linha fechada aparecem só os botões rápidos: ✓/✗ da justificativa ou o sininho.
    const rapidos = tipo === 'verd' ? [] : botoes;
    const m = msgs[r.oc];
    const comCk = tipo === 'verd' && podeConferir;
    return (
      <div key={r.oc} className={`rw2 ${tipo}${ab ? ' open' : ''}`} id={`o-${r.oc}`}>
        <div className="g2" role="button" tabIndex={0} aria-expanded={ab}
          onClick={() => alternar(setLinhas)(r.oc)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(setLinhas)(r.oc); } }}>
          {tipo === 'amar' ? <span className="ic-prio">{BANDEIRA}</span> : <span className="filete" aria-hidden="true" />}
          {comCk && (
            <span className={`ck2${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-label={`Marcar como conferida: ${r.titulo}`}
              aria-disabled={marcadas[r.oc] === 'salva'} onClick={(e) => { e.stopPropagation(); marcar(r.oc); }}>
              {on && <I d={D.ok} />}
            </span>
          )}
          {/* @decisao 03/12 Thomas ("Ícones: Quadrado" e "Avisos: Com borda"): ícone da categoria num quadradinho e etiqueta "Atrasada" em cada linha atrasada. */}
          {tipo !== 'amar' && <CatIcone cat={r.cat} />}
          <div className="tx"><b>{r.titulo}</b><small>{tipo === 'amar' ? `Prioritária · ${r.a2}` : r.a2}{r.justificativa && tipo === 'verm' ? ' · justificou' : ''}{tipo === 'verm' && <span className="tg vm etq-l">Atrasada</span>}</small></div>
          {r.foto && <span className="cam">{CAMERA}</span>}
          {rapidos.length > 0 && !ab && (
            <span className="rap">{rapidos.map((b) => (
              <button key={b.n} type="button" className={`rb2 ${b.c}`} aria-label={b.n} title={b.n} onClick={(e) => { e.stopPropagation(); b.f(); }}><I d={b.d} /></button>
            ))}</span>
          )}
        </div>
        {m && !ab && <p className={`at-msg${m.erro ? ' erro' : ''}`} role="status">{m.t}</p>}
        {ab && (
          <div className="det2">
            <dl className="inf">
              <dt>Dia</dt><dd>{r.dia}</dd>
              {r.definido && <><dt><I d={D.relogio} />Definido</dt><dd>{r.definido}</dd></>}
              {tipo === 'verd' && r.marcada && <><dt><I d={D.relogio} />Marcada</dt><dd>{r.marcada}</dd></>}
              {r.criadoPor && <><dt>Criado por</dt><dd>{r.criadoPor}</dd></>}
              {r.detalhes && <dd className="just txt"><b>Detalhes</b><span>{r.detalhes}</span></dd>}
              {r.justificativa && <dd className="just"><b>Justificativa</b><span>{r.justificativa}</span></dd>}
            </dl>
            {r.fotoUrl && <a href={r.fotoUrl} target="_blank" rel="noreferrer" className="foto2"><img src={r.fotoUrl} alt={`Foto de ${r.titulo}`} /></a>}
            {botoes.length > 0 && (
              <>
                <div className="at-acoes">
                  {botoes.map((b) => <button key={b.n} type="button" className={`rb ${b.c}`} aria-label={b.n} title={b.n} onClick={b.f}><I d={b.d} /></button>)}
                  <button type="button" className="qi" aria-label="O que significa cada ícone" aria-expanded={!!legendas[r.oc]} onClick={() => alternar(setLegendas)(r.oc)}>i</button>
                </div>
                <div className={`at-leg${legendas[r.oc] ? ' open' : ''}`}>
                  {botoes.map((b) => <div key={b.n} className="at-li"><span className={`rb mini ${b.c}`}><I d={b.d} /></span>{b.n}</div>)}
                </div>
              </>
            )}
            {recente && tipo !== 'verd' && <p className="at-msg"><span className="at-lembrado"><Icone nome="check" tam={14} />Lembrado às {horaCurtaDe(quando)}</span></p>}
            {m && <p className={`at-msg${m.erro ? ' erro' : ''}`} role="status">{m.t}</p>}
            <div className="at-acoes ctr"><Link prefetch={false} className="at-bt at-dia" href={r.href}><I d={D.agenda} />Ver o dia {r.art} {r.pessoa}</Link></div>
          </div>
        )}
      </div>
    );
  };

  const av = (p, tam = 34) => { const x = avatares[p.id] || {}; return <Avatar nome={p.nome} cor={x.cor || '#1a6fe0'} url={x.url} avatar={x.avatar} tam={tam} />; };

  // ═══ SEÇÃO: Sanfona por pessoa ═══
  const chave = aba === 'con' ? 'concluidas' : 'atrasadas';
  const comItens = pessoas.filter((p) => p[chave].length);
  const abertaId = aberta === undefined ? comItens[0]?.id : aberta;
  const sanfona = () => {
    if (!comItens.length) return <p className="vazio2">{aba === 'con' ? 'Nada para conferir.' : 'Nenhuma atrasada.'}</p>;
    return comItens.map((p) => {
      const L = p[chave];
      const on = abertaId === p.id;
      const naoGravadas = p.concluidas.filter((r) => !marcadas[r.oc]).map((r) => r.oc);
      return (
        <div key={p.id} className={`pes2${on ? ' on' : ''}`}>
          <button type="button" className="acc2" aria-expanded={on} onClick={() => setAberta(on ? null : p.id)}>
            {av(p)}<b>{p.nome}</b>
            <span className={`nn ${aba === 'con' ? 'verd' : 'verm'}`}>{L.length}</span>
            <span className="cv"><Icone nome="baixo" tam={20} /></span>
          </button>
          {on && (
            <div className="accb">
              {aba === 'con' && podeConferir && L.length > 1 && (
                <button type="button" className="cfbar2" disabled={!naoGravadas.length} onClick={() => naoGravadas.forEach((o) => marcar(o, true))}>
                  <I d={D.ok} />Conferir todos
                </button>
              )}
              {L.map((r) => Linha(r, aba === 'con' ? 'verd' : 'verm'))}
              <Link prefetch={false} className="dia2" href={`/hoje?m=${p.id}`}><I d={D.agenda} />Ver o dia {p.art} {p.nome}</Link>
            </div>
          )}
        </div>
      );
    });
  };

  // ═══ SEÇÃO: Cartão ═══
  return (
    <div className="card atn atn2">
      <div className="hd2">
        <h2>Precisa da sua atenção</h2>
        <div className="tabs2" role="tablist">
          <button type="button" role="tab" aria-selected={aba === 'atr'} className={`verm${aba === 'atr' ? ' on' : ''}`} onClick={() => { setAba('atr'); setAberta(undefined); }}><b>{nAtr}</b>{nAtr === 1 ? 'Atrasada' : 'Atrasadas'}</button>
          <button type="button" role="tab" aria-selected={aba === 'con'} className={`verd${aba === 'con' ? ' on' : ''}`} onClick={() => { setAba('con'); setAberta(undefined); }}><b>{nCon}</b>Para conferir</button>
          <button type="button" role="tab" aria-selected={aba === 'pes'} className={`azul${aba === 'pes' ? ' on' : ''}`} onClick={() => setAba('pes')}><b>{andamento.length || pessoas.length}</b>{(andamento.length || pessoas.length) === 1 ? 'Pessoa' : 'Pessoas'}</button>
        </div>
      </div>
      <div className="bd2">
        {children}
        {prioritarias.map((r) => Linha(r, 'amar'))}
        {aba === 'pes'
          ? (andamento.length ? andamento.map((p) => (
            <div key={p.id} className="pes-lin">
              <Link prefetch={false} className="acc2 lk" href={`/hoje?m=${p.id}`}>
                {av(p)}
                <span className="pes-tx"><b>{p.rotulo || p.nome}</b><small>{p.total === 0 ? 'Sem tarefas hoje' : p.falta.length ? `Falta: ${p.falta.join(', ')}${p.total - p.feitas > 3 ? '…' : ''}` : 'Tudo feito'}</small>{p.tela && <small>{p.tela}</small>}</span>
                {p.total > 0 && <span className="pes-n">{p.feitas} de {p.total}</span>}
                <span className="cv"><Icone nome="dir" tam={20} /></span>
              </Link>
              {p.lembrar && <Form acao={lembrarTela} className="pes-lembrar"><input type="hidden" name="membro" value={p.id} /><button className="btn sec peq">Lembrar de lançar a tela</button></Form>}
            </div>
          )) : <p className="vazio2">Ninguém ainda.</p>)
          : sanfona()}
      </div>
    </div>
  );
}
