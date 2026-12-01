'use client';
// @arquivo  AtencaoPessoas.js: parte de baixo do cartão "Precisa da sua atenção": prioritárias no topo e, por pessoa, as faixas Atrasadas e Concluídas.
// @tipo     componente
// @usa      app/acoes (conferir, conferirTodas, avaliarJustificativa, lembrarTarefa), components/Icone, lib/atencao (monta os dados), classes .atn em app/globals.css
// @usado-por app/(app)/painel/page.js
// @decisao  01/12: cada pessoa fica dentro de um quadro de borda leve (class quadro).
// @decisao  01/12 (prévia aprovada pelo Thomas): linha de 2 linhas (nome com reticências, pílula, data e hora, câmera, setinha); toque na linha abre e toque de novo recolhe;
//           botões redondos só com o que existe em cada tela, e o ⓘ explica cada ícone.
// @regra    caixinha de marcar: "Conferir todos" marca todas e cada uma marca ou desmarca. A conferência só é gravada 4 segundos depois, para dar tempo de desfazer (o banco não tem "desconferir").
// @cuidado  Refazer avisa a pessoa e a tarefa volta a pendente: por isso não tem janela de desfazer.
import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icone from '@/components/Icone';
import { conferir, conferirTodas, avaliarJustificativa, lembrarTarefa } from '@/app/acoes';

const ESPERA = 4000;
const I = ({ d }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const D = {
  ok: 'M20 6 9 17l-5-5',
  no: 'M5 5l14 14M19 5 5 19',
  sino: 'M4.5 18h15l-2.2-2.8V10.5a5.3 5.3 0 0 0-10.6 0v4.7zM10 21.5h4',
  relogio: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  agenda: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
};
const BANDEIRA = (
  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 21V3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M5 4c3-2 5 2 8 0s4-1 6 0v8c-2-1-3-2-6 0s-5-2-8 0z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);
const CAMERA = (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-label="Tem foto" role="img">
    <path d="M4 8h3l1.5-2h7L17 8h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);
// Hora de São Paulo no jeito do app: "15h" ou "15h30".
function horaCurta(d) {
  const [h, m] = new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }).split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}
const DUAS_HORAS = 2 * 60 * 60 * 1000;

export default function AtencaoPessoas({ prioritarias = [], pessoas = [], podeConferir = false }) {
  // ═══ SEÇÃO: Estado ═══
  const [faixas, setFaixas] = useState({});      // chave da faixa -> aberta
  const [linhas, setLinhas] = useState({});      // oc -> linha aberta
  const [legendas, setLegendas] = useState({});  // oc -> legenda do ⓘ aberta
  const [marcadas, setMarcadas] = useState({});  // oc -> true (marcada; ainda pode desfazer) ou 'salva'
  const [msgs, setMsgs] = useState({});          // oc -> { t, erro }
  const [lembrados, setLembrados] = useState({}); // oc -> hora do aviso
  const timers = useRef({});

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  // Link de fora (KPI "Atrasadas hoje" = #atrasadas): abre as faixas de atrasadas e rola até elas.
  useEffect(() => {
    const ir = () => {
      if (decodeURIComponent(window.location.hash.slice(1)) !== 'atrasadas') return;
      setFaixas((f) => { const n = { ...f }; pessoas.forEach((p) => { if (p.atrasadas.length) n[`${p.id}:atr`] = true; }); return n; });
      setTimeout(() => document.getElementById('atrasadas')?.scrollIntoView({ block: 'start' }), 50);
    };
    ir();
    window.addEventListener('hashchange', ir);
    return () => window.removeEventListener('hashchange', ir);
  }, [pessoas]);

  const dizer = (oc, t, erro = false) => setMsgs((m) => ({ ...m, [oc]: t ? { t, erro } : undefined }));
  const alternar = (set) => (k) => set((s) => ({ ...s, [k]: !s[k] }));

  // ═══ SEÇÃO: Ações ═══
  // @cuidado a gravação espera 4 s depois da última marca; "desmarcar" nesse tempo cancela.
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
  const conferirTodos = (ocs) => ocs.forEach((o) => marcar(o, true));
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
  // @cuidado Linha e Faixa são chamadas como funções (não como <Linha />), para o React não recriar a linha a cada toque.
  const Linha = ({ r, tipo }) => {
    const aberta = !!linhas[r.oc];
    const on = !!marcadas[r.oc];
    const quando = lembrados[r.oc] || r.lembrado;
    const recente = quando && Date.now() - new Date(quando).getTime() < DUAS_HORAS;
    // Botões que existem em cada tipo: o ⓘ e a legenda mostram só estes.
    const botoes = [];
    if (tipo === 'verm' && r.podeAvaliar) botoes.push({ c: 'ok', n: 'Aceitar', d: D.ok, f: () => chamar(r.oc, avaliarJustificativa, { aceitar: '1' }, 'Justificativa aceita.') }, { c: 'no', n: 'Negar', d: D.no, f: () => chamar(r.oc, avaliarJustificativa, { aceitar: '0' }, 'Justificativa negada.') });
    if (tipo !== 'verd' && r.podeLembrar && !recente) botoes.push({ c: 'sn', n: 'Lembrar', d: D.sino, f: () => lembrar(r.oc) });
    if (tipo === 'verd' && r.podeConferir) botoes.push({ c: 'ok', n: 'Conferir', d: D.ok, f: () => marcar(r.oc, true) }, { c: 'no', n: 'Refazer', d: D.no, f: () => chamar(r.oc, conferir, { valor: 'refazer' }, 'Pedido para refazer enviado.') });
    const m = msgs[r.oc];
    return (
      <div key={r.oc} className={`rw ${tipo}${aberta ? ' open' : ''}${tipo === 'verd' && !podeConferir ? ' sem-ck' : ''}`} id={`o-${r.oc}`}>
        <div className="g" role="button" tabIndex={0} aria-expanded={aberta}
          onClick={() => alternar(setLinhas)(r.oc)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(setLinhas)(r.oc); } }}>
          {tipo === 'verd' && podeConferir && (
            <span className={`ck${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-label={`Marcar como conferida: ${r.titulo}`}
              aria-disabled={marcadas[r.oc] === 'salva'}
              onClick={(e) => { e.stopPropagation(); marcar(r.oc); }} />
          )}
          <div className="a1">{r.prio && <span className="fl2" title="Prioritária">{BANDEIRA}</span>}{r.titulo}</div>
          <span className="p">{tipo === 'amar' ? 'Prioritária' : tipo === 'verm' ? 'Atrasada' : 'Concluída'}</span>
          <div className="a2">{r.a2}</div>
          <span className="c">{r.foto && CAMERA}</span>
          <span className="chv"><Icone nome="baixo" tam={18} /></span>
        </div>
        <div className="det">
          <dl className="inf">
            <dt>Dia</dt><dd>{r.dia}</dd>
            {r.definido && <><dt><I d={D.relogio} />Definido</dt><dd>{r.definido}</dd></>}
            {tipo === 'verd' && r.marcada && <><dt><I d={D.relogio} />Marcada</dt><dd>{r.marcada}</dd></>}
            {r.criadoPor && <><dt>Criado por</dt><dd>{r.criadoPor}</dd></>}
            {r.justificativa && <dd className="just"><b>Justificativa</b><span>{r.justificativa}</span></dd>}
          </dl>
          {r.fotoUrl && <a href={r.fotoUrl} target="_blank" rel="noreferrer" className="at-foto" style={{ marginTop: 10, height: 'auto', display: 'block', overflow: 'hidden' }}><img src={r.fotoUrl} alt={`Foto de ${r.titulo}`} style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block' }} /></a>}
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
          {recente && tipo !== 'verd' && <p className="at-msg"><span className="at-lembrado"><Icone nome="check" tam={14} />Lembrado às {horaCurta(quando)}</span></p>}
          {m && <p className={`at-msg${m.erro ? ' erro' : ''}`} role="status">{m.t}</p>}
          <div className="at-acoes ctr"><Link prefetch={false} className="at-bt at-dia" href={r.href}><I d={D.agenda} />Ver o dia {r.art} {r.pessoa}</Link></div>
        </div>
      </div>
    );
  };

  // ═══ SEÇÃO: Faixa que abre e recolhe ═══
  const Faixa = ({ k, n, cor, caixa, pilula, topo, children }) => {
    const aberta = !!faixas[k];
    return (
      <Fragment key={k}>
        <button type="button" className={`fx esc ${cor}${aberta ? ' open' : ''}`} aria-expanded={aberta} onClick={() => alternar(setFaixas)(k)}>
          <span className="nm">{n} {n === 1 ? 'atividade' : 'atividades'}</span>
          <span className={`pf ${caixa}`}>{pilula}</span>
          <span className="seta"><Icone nome="baixo" tam={20} /></span>
        </button>
        <div className={`cx ${caixa}${aberta ? ' open' : ''}`}>{topo}{children}</div>
      </Fragment>
    );
  };

  return (
    <div className="atn-lista">
      {prioritarias.map((r) => Linha({ r, tipo: 'amar' }))}
      {pessoas.map((p) => {
        const naoGravadas = p.concluidas.filter((r) => !marcadas[r.oc]).map((r) => r.oc);
        const resumo = [p.atrasadas.length && `${p.atrasadas.length} ${p.atrasadas.length === 1 ? 'atrasada' : 'atrasadas'}`, p.concluidas.length && `${p.concluidas.length} ${p.concluidas.length === 1 ? 'concluída' : 'concluídas'}`].filter(Boolean).join(' · ');
        return (
          <div key={p.id} className="quadro">
            <div className="pess"><Link prefetch={false} href={`/hoje?m=${p.id}`}><span className="nome">{p.nome}</span><small>{resumo}</small><span className="ir" aria-label={`Abrir o dia ${p.art} ${p.nome}`}><Icone nome="agenda" tam={20} /></span></Link></div>
            {p.atrasadas.length > 0 && Faixa({ k: `${p.id}:atr`, n: p.atrasadas.length, cor: 'verm', caixa: 'verm', pilula: p.atrasadas.length === 1 ? 'Atrasada' : 'Atrasadas', children: p.atrasadas.map((r) => Linha({ r, tipo: 'verm' })) })}
            {p.concluidas.length > 0 && Faixa({
              k: `${p.id}:con`, n: p.concluidas.length, cor: 'azul', caixa: 'verd', pilula: p.concluidas.length === 1 ? 'Concluída' : 'Concluídas',
              topo: podeConferir && p.concluidas.length > 1 ? <button type="button" className="cfbar" disabled={!naoGravadas.length} onClick={() => conferirTodos(naoGravadas)}>Conferir todos</button> : null,
              children: p.concluidas.map((r) => Linha({ r, tipo: 'verd' })),
            })}
          </div>
        );
      })}
    </div>
  );
}
