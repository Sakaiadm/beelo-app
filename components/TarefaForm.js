'use client';
// @arquivo  TarefaForm.js: formulário de criar/editar tarefa.
// @tipo     componente
// @usa      ./Icone, ./HorarioCampo, ./Form, app/acoes, lib/util, lib/sugestoes
// @usado-por app/(app)/tarefas/[id]/editar/page.js, app/(app)/tarefas/nova/page.js
// @decisao  "O que é": Tarefa ou Chegada (um toque de aviso aos pais, migração 0027). Só aparece para Pai e Mãe.
// @decisao  04/12 Thomas (análise de navegação): N2 Salvar preso embaixo; N3 "Suas tarefas" nas Sugestões; N4 sugestões logo abaixo do campo ao digitar; N6 Sugestões abrem na categoria mais usada e na idade de quem recebe; N7 horário aprendido por pessoa; N8 horário fecha ao tocar num atalho, com "Mais usados".
// @decisao  01/12: categoria abre para baixo em grade de ícones ("Sem categoria" primeiro, "Outros" por último).
// @decisao  30/11: sem "Mais opções"; todos os campos ficam à mostra, com rolagem da tela.
// @decisao  D1 (testes de 03/12, Thomas): a semana começa na segunda em tudo. O resumo de "Personalizar" também ("Seg., Qua. e Dom.").
import Link from 'next/link';
import Icone from './Icone';
import HorarioCampo from './HorarioCampo';
import { useState } from 'react';
import Form from './Form';
import { salvarTarefa } from '@/app/acoes';
import { hhmm, CORES_CAT } from '@/lib/util';

// @decisao 04/12 Thomas (prévia): a categoria é obrigatória.
// @decisao 05/12 Thomas (prévia "Categoria: aviso discreto", caminho 1): sem aviso de texto e sem Salvar cinza.
//   O Salvar fica sempre azul; sem categoria, o toque sobe a tela até o campo, abre a grade e o campo brilha em mel uma vez.
// Cada categoria usa a cor do próprio padrão do app (CORES_CAT), no quadradinho da grade.
const corCat = (c) => CORES_CAT[c?.cor] || CORES_CAT.cinza;
import { SUGESTOES, IDADES, ICONE_CAT, ICONE_SEM_CAT, CHEGADAS, resumoSugestao } from '@/lib/sugestoes';


const SEG_SEX = [1, 2, 3, 4, 5];
const DIAS_NOME = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const DIAS_ABREV = ['Dom.', 'Seg.', 'Ter.', 'Qua.', 'Qui.', 'Sex.', 'Sáb.'];
const NOME_CURTO = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const ARTIGO = ['no', 'na', 'na', 'na', 'na', 'na', 'no'];
function rotulos(inicio) {
  const dt = /^\d{4}-\d{2}-\d{2}$/.test(inicio || '') ? new Date(inicio + 'T12:00:00Z') : null;
  const ds = dt ? dt.getUTCDay() : null;
  return {
    uma: 'Uma vez', diaria: 'Diariamente', semana: 'Seg. a Sex.',
    semanal: ds == null ? 'Toda semana' : `Toda semana, ${ARTIGO[ds]} ${NOME_CURTO[ds]}`,
    mensal: dt ? `Todo mês, no dia ${dt.getUTCDate()}` : 'Todo mês',
  };
}

function opcaoInicial(t) {
  if (!t) return 'diaria';
  if (t.tipo === 'pontual') return 'uma';
  if (t.recorrencia === 'diaria') return 'diaria';
  if (t.recorrencia === 'semanal') return 'semanal';
  if (t.recorrencia === 'mensal') return 'mensal';
  const d = [...(t.dias_semana || [])].sort().join();
  return d === SEG_SEX.join() ? 'semana' : 'pers';
}

export default function TarefaForm({ t, filhos, categorias, usos, ultimas, ultimasPessoa, propriasPessoa = {}, maisUsados = [], catMais = '', gestor, hoje, voltar, euId, paraId, tipoInicial, telaHref }) {
  const [opcao, setOpcao] = useState(opcaoInicial(t));
  const [dias, setDias] = useState(t?.recorrencia === 'dias_semana' && t.dias_semana?.length ? [...t.dias_semana] : SEG_SEX);
  const [folha, setFolha] = useState(null); // null | 'repetir' | 'pers'
  const [fim, setFim] = useState(t?.data_fim || '');
  const [titulo, setTitulo] = useState(t?.titulo || '');
  const [cat, setCat] = useState(t?.categoria_id || '');
  const [catAberta, setCatAberta] = useState(false);
  // Caminho 1: "falta" deixa o contorno mel até escolher; "pisca" muda a cada toque para o brilho repetir.
  const [catFalta, setCatFalta] = useState(0);
  const catAtual = categorias.find((c) => c.id === cat);
  const [hora, setHora] = useState({ i: hhmm(t?.hora_inicio) || '', f: hhmm(t?.hora_fim) || '', n: 0 });
  const comHora = !!hora.i;
  const [adiar, setAdiar] = useState(t ? !!t.permite_adiar : false);
  const [livre, setLivre] = useState(t ? !!t.adiar_livre : false);
  const [justif, setJustif] = useState(!!t?.exige_justificativa);
  const [foto, setFoto] = useState(!!t?.exige_foto);
  const [prio, setPrio] = useState(!!t?.prioritaria);
  // Chegada (migração 0027): tarefa de um toque ("Cheguei"/"Tudo certo"). Só Pai e Mãe criam.
  const [chegada, setChegada] = useState(t?.especial === 'chegada' || tipoInicial === 'chegada');
  const [lembrarPessoa, setLembrarPessoa] = useState(t ? t.chegada_lembrar !== false : true);
  const [avisarPais, setAvisarPais] = useState(!!t?.chegada_avisar_pais);
  const [para, setPara] = useState(t?.responsavel_id || paraId || (filhos.find((f) => f.id !== euId) || filhos[0])?.id || '');
  const pessoaAtual = filhos.find((f) => f.id === para);
  const SUAS = 'Suas tarefas';
  // 04/12 (Thomas): 'Suas tarefas' é da pessoa que recebe a tarefa; começa vazia e enche com o uso dela.
  const proprias = propriasPessoa[para] || [];
  // @regra N6: abre em "Suas tarefas" (se a família já tem), senão na categoria mais usada, senão em Casa; a idade é a de quem recebe a tarefa.
  const [fCat, setFCat] = useState(proprias.length ? SUAS : (catMais || 'Casa'));
  const [fIdade, setFIdade] = useState(pessoaAtual?.faixa || '');
  const [sugOculta, setSugOculta] = useState(false); // N4: some depois de escolher uma linha
  const [inicio, setInicio] = useState(t?.data_inicio || hoje);
  const ROTULO = rotulos(inicio);
  const uma = opcao === 'uma';
  const diasEnviados = opcao === 'semana' ? SEG_SEX : opcao === 'pers' ? dias : [];
  const resumo = opcao === 'pers'
    ? [...dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DIAS_ABREV[d]).join(', ').replace(/, ([^,]*)$/, ' e $1')
    : ROTULO[opcao];
  const escolher = (o) => { setOpcao(o); setFolha(null); };
  // Personalizar precisa de pelo menos um dia: o último não desmarca (e a tela explica).
  const [umDia, setUmDia] = useState(false);
  const alternarDia = (d) => {
    if (dias.includes(d) && dias.length === 1) { setUmDia(true); return; }
    setUmDia(false); setDias((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  };
  const usar = (s0) => {
    const x = dados(s0);
    setSugOculta(true);
    setTitulo(x.nome); setOpcao(x.rec); setDias(x.dias || SEG_SEX); setFoto(!!x.foto);
    // N3: tarefa com nome próprio traz a categoria da última vez (a categoria é obrigatória).
    setCat(x.cat ? (categorias.find((c) => c.nome.toLowerCase().startsWith(x.cat.toLowerCase()))?.id || '') : (ultimasPessoa?.[para]?.[x.nome]?.categoria_id || ultimas?.[x.nome]?.categoria_id || cat || ''));
    setHora((h) => ({ i: x.hora || '', f: '', n: h.n + 1 })); setFolha(null);
  };
  // @regra Chegada também lembra a última gravação do grupo (horário, frequência e dias) para aquele destino.
  const usarChegada = (n) => {
    const u = ultimasPessoa?.[para]?.[n] || ultimas?.[n];
    setTitulo(n);
    if (u) { setOpcao(opcaoInicial(u)); setDias(u.dias_semana?.length ? u.dias_semana : SEG_SEX); setHora((h) => ({ i: u.hora || '', f: '', n: h.n + 1 })); }
    setFolha(null);
  };
  // N3: tarefa com nome próprio vira uma sugestão com a última gravação (da pessoa ou do grupo).
  const suasSug = proprias.map((nome) => ({ nome, cat: '', idade: 'caj', rec: 'diaria', propria: true }));
  const catsSug = [...(suasSug.length ? [SUAS] : []), ...new Set(SUGESTOES.map((x) => x.cat))];
  // N4: ao digitar 2 letras, até 3 linhas (primeiro as que começam com o texto; tarefas da família antes das fixas).
  const norm = (z) => z.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = norm(titulo.trim());
  const achadas = (!t?.id && !chegada && !sugOculta && q.length >= 2)
    ? [...suasSug, ...SUGESTOES].filter((x) => norm(x.nome).includes(q) && norm(x.nome) !== q)
        .sort((a, b) => (norm(b.nome).startsWith(q) - norm(a.nome).startsWith(q))).slice(0, 3)
    : [];
  // @regra Mais usadas sobem: com 2 usos ou mais na família, a sugestão vai para o topo (mais usada primeiro); o resto segue a ordem de "mais provável" do arquivo.
  // @regra Sugestão = última gravação do grupo: horário, frequência e dias da tarefa mais recente com o mesmo nome (`ultimas`). Sem histórico, vale o que vem no arquivo.
  const dados = (x) => {
    const u = ultimasPessoa?.[para]?.[x.nome] || ultimas?.[x.nome];
    if (!u) return x;
    const rec = opcaoInicial(u);
    return { ...x, rec, dias: u.dias_semana?.length ? u.dias_semana : x.dias, hora: u.hora };
  };
  const pesoNome = (nome) => { const u = usos?.[nome] || 0; return u >= 2 ? u : 0; };
  const peso = (x) => pesoNome(x.nome);
  const listaSug = (fCat === SUAS ? suasSug : SUGESTOES).map((x, k) => ({ x, k })).filter(({ x }) => (fCat === SUAS || x.cat === fCat) && (fCat === SUAS || !fIdade || x.idade.includes(fIdade)))
    .sort((a, b) => peso(b.x) - peso(a.x) || a.k - b.k).map(({ x }) => x);
  // Sobe até o campo Categoria (um pouco abaixo da barra de cima), abre a grade e dá uma vibradinha onde o celular permite.
  const levarAteCategoria = () => {
    setCatAberta(true);
    setCatFalta((n) => n + 1);
    const el = document.getElementById('categoria');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
    try { navigator.vibrate?.(30); } catch { /* sem vibração: tudo bem */ }
  };
  const voltarPers = () => { if (dias.length === 0) setDias(SEG_SEX); setOpcao('pers'); setFolha('repetir'); };
  return (
    <Form acao={salvarTarefa} className="card">
      {t?.id && <input type="hidden" name="id" value={t.id} />}
      {voltar && <input type="hidden" name="voltar" value={voltar} />}
      <input type="hidden" name="tipo" value={uma ? 'pontual' : 'recorrente'} />
      <input type="hidden" name="chegada" value={chegada ? '1' : '0'} />
      <input type="hidden" name="era_chegada" value={t?.especial === 'chegada' ? '1' : '0'} />
      {(gestor || telaHref) && (
        <>
          {/* @decisao 30/11 Thomas: seletor Tarefa | Chegada | Tela, sem o rótulo "O que é". "Tela" abre o formulário do Combinado em /tela (nova tarefa apenas). */}
          <div className="seg" role="radiogroup" aria-label="Tipo" style={{ marginTop: 0 }}>
            <button type="button" role="radio" aria-checked={!chegada} className={!chegada ? 'on' : ''} onClick={() => setChegada(false)}>Tarefa</button>
            {gestor && <button type="button" role="radio" aria-checked={chegada} className={chegada ? 'on' : ''} onClick={() => setChegada(true)}>Chegada</button>}
            {!t?.id && <Link prefetch={false} href={gestor ? `/tela?de=nova&m=${paraId || (filhos.find((f) => f.id !== euId) || filhos[0])?.id || ''}` : telaHref}>Tela</Link>}
          </div>
          {chegada && <p className="peq-cinza" style={{ margin: '-4px 0 6px' }}>Um toque em &quot;Cheguei&quot; avisa você. Sem rastrear o celular.</p>}
        </>
      )}
      <input type="hidden" name="recorrencia" value={opcao === 'semana' || opcao === 'pers' ? 'dias_semana' : opcao === 'uma' ? '' : opcao} />
      {diasEnviados.map((d) => <input key={d} type="hidden" name="dias" value={d} />)}
      <input type="hidden" name="data_fim" value={uma ? '' : fim} />
      {t?.id ? <label htmlFor="titulo" style={{ marginTop: gestor ? undefined : 0 }}>Tarefa</label> : chegada ? (
        // @regra Chegada: botão Sugestões abre a lista de destinos (lib/sugestoes.js CHEGADAS); um toque preenche o título.
        <div className="rot-sug">
          <label htmlFor="titulo" style={{ marginTop: gestor ? undefined : 0 }}>Tarefa</label>
          <button type="button" className="btn peq sugestao-btn" onClick={() => setFolha('cheg')}><Icone nome="lampada" tam={18} cor="#fff" />Sugestões</button>
        </div>
      ) : (
        <div className="rot-sug">
          <label htmlFor="titulo" style={{ marginTop: gestor ? undefined : 0 }}>Tarefa</label>
          <button type="button" className="btn peq sugestao-btn" onClick={() => setFolha('sug')}><Icone nome="lampada" tam={18} cor="#fff" />Sugestões</button>
        </div>
      )}
      <input id="titulo" name="titulo" required maxLength={100} value={titulo} onChange={(e) => { setTitulo(e.target.value); setSugOculta(false); }} placeholder={chegada ? 'Ex.: Chegar na escola' : 'Ex.: Arrumar o quarto'} autoComplete="off" />
      {achadas.length > 0 && (
        <div className="achadas" role="listbox" aria-label="Sugestões para o que você digitou">
          {achadas.map((x) => <button key={x.nome} type="button" role="option" aria-selected="false" onClick={() => usar(x)}><span>{x.nome}</span><small>{resumoSugestao(dados(x))}</small></button>)}
        </div>
      )}
      {gestor && <>
        <label htmlFor="responsavel">Para quem</label>
        <select id="responsavel" name="responsavel" value={para} onChange={(e) => { setPara(e.target.value); setFIdade(filhos.find((f) => f.id === e.target.value)?.faixa || ''); }} required>
          {filhos.map((f) => <option key={f.id} value={f.id}>{f.id === euId ? `Eu mesmo (${f.nome})` : f.nome}</option>)}
        </select>
      </>}
      <label htmlFor="repetir">Repetir</label>
      <button id="repetir" type="button" className="campo-botao" onClick={() => setFolha('repetir')}><span>{resumo}</span><span aria-hidden="true">›</span></button>
      <label htmlFor="horario">{chegada ? 'Horário esperado (opcional)' : 'Horário'}</label>
      <HorarioCampo key={hora.n} fechaNoAtalho maisUsados={maisUsados} rotulo={chegada ? 'Horário esperado' : 'Horário'} inicio={hora.i} fim={hora.f} aoMudar={(i, f) => setHora((h) => ({ ...h, i, f }))} />
      {chegada && (
        <div className="chaves-form" style={{ marginTop: 14 }}>
          <label className="check"><input type="checkbox" name="chegada_lembrar" value="1" checked={lembrarPessoa} onChange={(e) => setLembrarPessoa(e.target.checked)} /><span>Lembrar a pessoa se não tocar<small style={{ display: 'block', color: 'var(--cinza)', fontWeight: 400 }}>15 minutos depois do horário. Só ela recebe.</small></span></label>
          <label className="check" style={{ marginTop: 12 }}><input type="checkbox" name="chegada_avisar_pais" value="1" checked={avisarPais} onChange={(e) => setAvisarPais(e.target.checked)} /><span>Avisar você se ainda não chegou<small style={{ display: 'block', color: 'var(--cinza)', fontWeight: 400 }}>30 minutos depois do horário, bem leve.</small></span></label>
        </div>
      )}
      {folha === 'cheg' && (
        <div className="folha" role="dialog" aria-modal="true" aria-label="Sugestões de chegada">
          <div className="folha-in">
            <div className="folha-cab"><button type="button" className="folha-volta" aria-label="Voltar" onClick={() => setFolha(null)}><Icone nome="esq" tam={26} /></button><h2>Sugestões de chegada</h2></div>
            <div className="folha-lista">
              {CHEGADAS.map((n, k) => ({ n, k })).sort((a, b) => pesoNome(b.n) - pesoNome(a.n) || a.k - b.k).map(({ n }) => (
                <button key={n} type="button" onClick={() => { usarChegada(n); }}><span>{n}</span><span aria-hidden="true">›</span></button>
              ))}
            </div>
          </div>
        </div>
      )}
      {folha === 'sug' && (
        <div className="folha" role="dialog" aria-modal="true" aria-label="Sugestões">
          <div className="folha-in">
            <div className="folha-cab"><button type="button" className="folha-volta" aria-label="Voltar" onClick={() => setFolha(null)}><Icone nome="esq" tam={26} /></button><h2>Sugestões</h2></div>
            <div className="grade-cat" role="group" aria-label="Categoria">
              {catsSug.map((c) => { const k = corCat(categorias.find((x) => x.nome === c)); return <button key={c} type="button" className={fCat === c ? 'on' : ''} aria-pressed={fCat === c} onClick={() => setFCat(c)}><span className={`cat-ic${c === SUAS ? ' estrela-ic' : ''}`} style={c === SUAS ? { background: '#FFF6DC', color: '#F5B82E' } : { background: k[0], color: k[1] }}><Icone nome={c === SUAS ? 'estrela' : (ICONE_CAT[c] || 'etiqueta')} tam={22} larg={1.8} /></span><span>{c}</span></button>; })}
            </div>
            {fCat !== SUAS && <div className="seg ajusta" role="group" aria-label="Idade">
              <button type="button" className={fIdade === '' ? 'on' : ''} aria-pressed={fIdade === ''} onClick={() => setFIdade('')}>Todas</button>
              {IDADES.map(([k, n]) => <button key={k} type="button" className={fIdade === k ? 'on' : ''} aria-pressed={fIdade === k} onClick={() => setFIdade(k)}>{n}</button>)}
            </div>}
            <div className="folha-lista">
              {listaSug.length === 0 && <div style={{ padding: 16, color: 'var(--cinza)' }}>Nenhuma sugestão para essa idade nesta categoria.</div>}
              {listaSug.map((x) => (
                <button key={x.nome} type="button" onClick={() => usar(x)}>
                  <span>{x.nome}<small style={{ display: 'block', color: 'var(--cinza)', fontSize: 'var(--f-apoio)' }}>{resumoSugestao(dados(x))}</small></span><span aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {(folha === 'repetir' || folha === 'pers') && (
        <div className="folha" role="dialog" aria-modal="true" aria-label={folha === 'pers' ? 'Personalizar' : 'Repetir'}>
          <div className="folha-in">
            <div className="folha-cab">
              <button type="button" className="folha-volta" aria-label="Voltar" onClick={folha === 'pers' ? voltarPers : () => setFolha(null)}><Icone nome="esq" tam={26} /></button>
              <h2>{folha === 'pers' ? 'Personalizar' : 'Repetir'}</h2>
            </div>
            {folha === 'repetir' && (
              <>
                <div className="folha-lista">
                  {['uma', 'diaria', 'semana'].map((o) => (
                    <button key={o} type="button" className={opcao === o ? 'sel' : ''} onClick={() => escolher(o)}>{ROTULO[o]}</button>
                  ))}
                  <button type="button" className={opcao === 'pers' ? 'sel' : ''} onClick={() => { if (dias.length === 0) setDias(SEG_SEX); setFolha('pers'); }}>
                    <span>Personalizar{opcao === 'pers' ? ` · ${resumo}` : ''}</span><span aria-hidden="true">›</span>
                  </button>
                </div>
              </>
            )}
            {folha === 'pers' && (
              <div className="folha-lista">
                {DIAS_NOME.map((n, i) => ({ n, i })).sort((x, y) => ((x.i + 6) % 7) - ((y.i + 6) % 7)).map(({ n, i }) => (
                  <button key={i} type="button" role="checkbox" aria-checked={dias.includes(i)} onClick={() => alternarDia(i)}>
                    <span>{n}</span><span className={`bolinha ${dias.includes(i) ? 'on' : ''}`} aria-hidden="true">{dias.includes(i) ? '✓' : ''}</span>
                  </button>
                ))}
                {umDia && <p className="ajuda" role="status" style={{ padding: '8px 16px', margin: 0 }}>Escolha pelo menos um dia.</p>}
              </div>
            )}
          </div>
        </div>
      )}
      {/* @decisao 30/11 Thomas: sem "Mais opções". Tudo fica à mostra e a pessoa rola a tela (vale para Tarefa e Chegada). */}
      <div>
        <label>Categoria</label>
        {/* @decisao 01/12 Thomas: a categoria abre para baixo, na mesma tela, em grade de ícones (igual às Sugestões). 04/12: sem "Sem categoria"; a categoria é escolhida (obrigatória). "Outros" vem por último. */}
        <button type="button" id="categoria" className={`cat-campo${catFalta && !cat ? ' falta' : ''}`} key={`cat-${catFalta}`} aria-expanded={catAberta} onClick={() => setCatAberta((v) => !v)}>
          {catAtual
            ? <span className="cat-ic" style={{ background: corCat(catAtual)[0], color: corCat(catAtual)[1] }}><Icone nome={ICONE_CAT[catAtual.nome] || 'etiqueta'} tam={20} larg={1.8} /></span>
            : <Icone nome={ICONE_SEM_CAT} tam={20} larg={1.8} />}
          <span>{catAtual ? catAtual.nome : 'Escolha a categoria'}</span>
          <Icone nome="baixo" tam={18} />
        </button>
        {catAberta && (
          <div className="grade-cat cat-painel" role="radiogroup" aria-label="Categoria">
            {categorias.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={cat === c.id} className={cat === c.id ? 'on' : ''} onClick={() => { setCat(c.id); setCatAberta(false); setCatFalta(0); }}>
                <span className="cat-ic" style={{ background: corCat(c)[0], color: corCat(c)[1] }}><Icone nome={ICONE_CAT[c.nome] || 'etiqueta'} tam={22} larg={1.8} /></span><span>{c.nome}</span>
              </button>
            ))}
          </div>
        )}
        <input type="hidden" name="categoria" value={cat} />
        <div className="linha">
          <div><label htmlFor="data_inicio">{uma ? 'Data' : 'Começa em'}</label>
            <input id="data_inicio" type="date" name="data_inicio" value={inicio} onChange={(e) => setInicio(e.target.value)} required /></div>
          {!uma && (
            <div><label htmlFor="fim_data">Termina em</label>
              {fim ? (
                <div className="fim-campo">
                  <input id="fim_data" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
                  <button type="button" className="fim-x" onClick={() => setFim('')} aria-label="Voltar para Nunca termina">✕</button>
                </div>
              ) : (
                <button id="fim_data" type="button" className="campo-botao" onClick={() => setFim(inicio)}><span>Nunca</span><span aria-hidden="true">›</span></button>
              )}</div>
          )}
        </div>
        {!chegada && <div className="chaves-form">
          <label className="check"><input type="checkbox" name="exige_foto" value="1" checked={foto} onChange={(e) => setFoto(e.target.checked)} /><span>Exige foto para concluir{foto && <small>A foto precisa ser de hoje.</small>}</span></label>
          {gestor && <label className="check"><input type="checkbox" name="permite_adiar" value="1" checked={adiar} onChange={(e) => setAdiar(e.target.checked)} /><span>Pode adiar{adiar && <small>{livre ? 'A pessoa pode adiar 1 dia sozinha, uma vez por semana.' : 'A pessoa pede e você aprova.'}</small>}</span></label>}
          {gestor && adiar && <label className="check"><input type="checkbox" name="adiar_livre" value="1" checked={livre} onChange={(e) => setLivre(e.target.checked)} /><span>Pode adiar 1 dia sem pedir<small>Uma vez por semana. Você só recebe o aviso.</small></span></label>}
          {gestor && <label className="check"><input type="checkbox" name="exige_justificativa" value="1" checked={justif} onChange={(e) => setJustif(e.target.checked)} /><span>Exige justificativa se atrasar{justif && <small>Sem ela, a tarefa atrasada não conclui.</small>}</span></label>}
          <label className="check"><input type="checkbox" name="prioritaria" value="1" checked={prio} onChange={(e) => setPrio(e.target.checked)} /><span>Prioritária <Icone nome="bandeira" tam={16} cor="var(--prio)" />{prio && <small>Vem primeiro na lista.</small>}</span></label>
          {comHora && (
            <div>
              <label style={{ marginTop: 0 }}>Lembrete</label>
              <Lembrete inicial={t?.lembrete_min} />
            </div>
          )}
        </div>}
        <label htmlFor="descricao">Detalhes (opcional)</label>
        <textarea id="descricao" name="descricao" maxLength={1000} defaultValue={t?.descricao || ''} />
      </div>
      {/* @regra Caminho 1 (05/12): sem categoria, o Salvar não envia; leva a pessoa até o campo. */}
      <div className="salvar-fixo"><button className="btn bloco" onClick={(e) => { if (cat) return; e.preventDefault(); levarAteCategoria(); }}>Salvar tarefa</button></div>
    </Form>
  );
}

// Lembrete (D5, prévia das correções, 04/12): 5 opções lado a lado, para toda tarefa com horário (Raio-X V6: sem lista suspensa).
// "Nenhum" deixa o campo vazio (sem lembrete). "Na hora" é 0 minutos: o aviso sai no horário marcado.
function Lembrete({ inicial }) {
  const [v, setV] = useState(inicial == null ? '' : String(inicial));
  const ops = [['', 'Nenhum'], ['0', 'Na hora'], ['15', '15 min'], ['30', '30 min'], ['60', '1 h']];
  return (
    <>
      <div className="seg ajusta" role="radiogroup" aria-label="Lembrete">
        {ops.map(([k, r]) => <button key={k} type="button" role="radio" aria-checked={v === k} className={v === k ? 'on' : ''} onClick={() => setV(k)}>{r}</button>)}
      </div>
      <input type="hidden" name="lembrete_min" value={v} />
    </>
  );
}
