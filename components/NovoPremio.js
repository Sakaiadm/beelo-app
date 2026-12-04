'use client';
// @arquivo  NovoPremio.js: botão "+ Prêmio" da Vitrine; abre a tela de novo prêmio (digitar ou escolher uma sugestão).
// @tipo     componente
// @usa      ./Form, ./Icone, app/acoes-desafios, lib/desafios (PREMIOS)
// @usado-por app/(app)/desafios/premios/page.js
// @decisao  27/11 Thomas: mesma mecânica de "+ Tarefa": "+ Prêmio" abre a tela com os campos e um botão Sugestões (lâmpada);
//           tocar numa sugestão só preenche nome e valor, que ainda dá para mudar. A sugestão continua na lista (a Vitrine ganha uma cópia).
// @decisao  28/11 Thomas: o Responsável digita só o valor aproximado em reais e o app converte em moedas (1 moeda = R$ 0,25 por padrão); dá para ajustar 10%.
// @cuidado  a criança nunca vê reais; aqui é a tela do Responsável. Só o preço em moedas vale (o valor em reais é guardado para mostrar "≈ R$").
import { useState } from 'react';
import Form from './Form';
import Icone from './Icone';
import { adicionarPremio } from '@/app/acoes-desafios';
import { moedasDe, reaisDe } from '@/lib/desafios';

const FAIXA = { ate8: 'até 8 anos', mais8: '9 anos ou mais', todos: 'qualquer idade', teen: 'adolescente' };
const CATS_CRIANCA = [
  ['Comidas e doces', ['s1', 's6', 's7', 's8', 's11', 's12', 's13', 's15', 's16', 's22', 'v1', 'v11', 'v14', 'v15']],
  ['Brincadeiras em casa', ['s2', 's3', 's4', 's5', 's9', 's10', 's14', 's17', 's18', 's19', 'v2', 'v9', 'v10', 'v20', 'g4']],
  ['Passeios', ['s21', 'v3', 'v4', 'v5', 'v6', 'v8', 'v13', 'v16', 'v17', 'v18', 'v19', 'v21', 'v22', 'g11']],
  ['Com a família', ['v12', 'g2', 'g5']],
  ['Presentes e festas', ['s20', 'g1', 'g3', 'g6', 'g7', 'g8', 'g10', 'g12', 'g13', 'g14', 'g15', 'g16', 'g17', 'g18']],
  ['Aprender', ['g9']],
];
const CATS_TEEN = [
  ['Escolhas em casa', ['u1', 'u2', 'u3', 'u4', 'u6', 'u8', 'u15', 'u17']],
  ['Amigos e liberdade', ['u7', 'u9', 'u10', 'u11', 'u13']],
  ['Tela e tecnologia', ['u5', 'u16', 'u18', 'x1', 'x2', 'x3']],
  ['Compras e estilo', ['u12', 'u14', 'x4']],
  ['Eventos e cursos', ['u19', 'u20', 'u21', 'x6']],
];


export default function NovoPremio({ itens, teen, centavos = 25 }) {
  // N23 (04/12, Thomas): cada sugestão tem um "+" que acrescenta na hora (preço sugerido) e deixa a lista aberta; tocar no nome continua abrindo o formulário.
  const [feitos, setFeitos] = useState({}); // id -> 'indo' | 'ok' | mensagem de erro
  const acrescentar = async (p) => {
    setFeitos((f) => ({ ...f, [p.id]: 'indo' }));
    const fd = new FormData(); fd.set('catalogo', p.id);
    try { const r = await adicionarPremio(null, fd); setFeitos((f) => ({ ...f, [p.id]: r?.erro ? r.erro : 'ok' })); } catch { setFeitos((f) => ({ ...f, [p.id]: 'Sem internet. Tente de novo.' })); }
  };
  const [aberto, setAberto] = useState(false);
  const [sug, setSug] = useState(null); // null | 'cats' | nome da categoria
  const [nome, setNome] = useState('');
  const [custo, setCusto] = useState(teen ? 320 : 120);
  const [reais, setReais] = useState(String(reaisDe(teen ? 320 : 120, centavos)));
  const mudarReais = (v) => { setReais(v); const n = Number(String(v).replace(',', '.')); if (n > 0) setCusto(moedasDe(n, centavos)); };
  const ajustar = (f) => setCusto((c) => Math.max(1, Math.round(Number(c) * f)));
  const [faixa, setFaixa] = useState(teen ? 'teen' : 'todos');
  const cats = teen ? CATS_TEEN : CATS_CRIANCA;
  const nos = new Set(cats.flatMap(([, ids]) => ids));
  const grupos = [...cats.map(([n, ids]) => [n, itens.filter((p) => ids.includes(p.id))]), ['Outras ideias', itens.filter((p) => !nos.has(p.id))]].filter(([, l]) => l.length);
  const grupo = grupos.find(([n]) => n === sug);
  const usar = (p) => { setNome(p.nome); setCusto(p.custo); setReais(String(reaisDe(p.custo, centavos))); setFaixa(p.faixa); setSug(null); };
  const fechar = () => { setAberto(false); setSug(null); };
  return (
    <>
      <button type="button" className="btn peq" onClick={() => setAberto(true)}><Icone nome="mais" tam={18} cor="#fff" />Prêmio</button>
      {aberto && (
        <div className="folha" role="dialog" aria-modal="true" aria-label="Novo prêmio">
          <div className="folha-in">
            {sug ? (
              <>
                <div className="folha-cab"><button type="button" className="folha-volta" aria-label="Voltar" onClick={() => setSug(sug === 'cats' ? null : 'cats')}><Icone nome="esq" tam={26} /></button><h2>{grupo ? grupo[0] : 'Sugestões'}</h2></div>
                <div className="folha-lista">
                  {sug === 'cats' && grupos.map(([n, l]) => (
                    <button key={n} type="button" onClick={() => setSug(n)}><span>{n}</span><span aria-hidden="true" style={{ color: 'var(--cinza)' }}>{l.length} ›</span></button>
                  ))}
                  {grupo && grupo[1].map((p) => (
                    <div key={p.id} className="lin-sug">
                      <button type="button" onClick={() => usar(p)}>
                        <span>{p.nome}<small style={{ display: 'block', color: 'var(--cinza)', fontSize: 'var(--f-apoio)' }}>{p.custo} moedas · {FAIXA[p.faixa]}</small>{feitos[p.id] && feitos[p.id] !== 'ok' && feitos[p.id] !== 'indo' && <small style={{ display: 'block', color: 'var(--erro)' }}>{feitos[p.id]}</small>}</span>
                      </button>
                      <button type="button" className={`mais-sug${feitos[p.id] === 'ok' ? ' ok' : ''}`} disabled={feitos[p.id] === 'indo' || feitos[p.id] === 'ok'} aria-label={feitos[p.id] === 'ok' ? `${p.nome} já está na Vitrine` : `Acrescentar ${p.nome} à Vitrine`} onClick={() => acrescentar(p)}>
                        {feitos[p.id] === 'ok' ? <Icone nome="check" tam={20} /> : <Icone nome="mais" tam={20} />}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="folha-cab"><button type="button" className="folha-volta" aria-label="Voltar" onClick={fechar}><Icone nome="esq" tam={26} /></button><h2>Novo prêmio</h2></div>
                <Form acao={adicionarPremio} aoConcluir={() => setTimeout(() => { fechar(); setNome(''); }, 900)}>
                  <div className="rot-sug">
                    <label htmlFor="np-nome" style={{ marginTop: 0 }}>Prêmio</label>
                    <button type="button" className="btn peq sugestao-btn" onClick={() => setSug('cats')}><Icone nome="lampada" tam={18} cor="#fff" />Sugestões</button>
                  </div>
                  <input id="np-nome" name="nome" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} placeholder={teen ? 'Ex.: escolher a pizza da sexta' : 'Ex.: passeio no shopping'} />
                  <label htmlFor="np-reais">Valor aproximado em reais</label>
                  <input id="np-reais" name="reais" inputMode="decimal" value={reais} onChange={(e) => mudarReais(e.target.value)} placeholder="Ex.: 80" />
                  <input type="hidden" name="custo" value={custo} />
                  <div className="card" style={{ textAlign: 'center', marginTop: 12, padding: 14 }}>
                    <small className="peq-cinza">Preço em moedas para {teen ? 'o adolescente' : 'a criança'}</small>
                    <div style={{ fontSize: 28, fontWeight: 800, marginTop: 2 }}>{custo} {custo === 1 ? 'moeda' : 'moedas'}</div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 8 }}>
                      <button type="button" className="btn sec peq" onClick={() => ajustar(0.9)}>− 10%</button>
                      <button type="button" className="btn sec peq" onClick={() => ajustar(1.1)}>+ 10%</button>
                    </div>
                  </div>
                  {teen ? <input type="hidden" name="faixa" value="teen" /> : (
                    <>
                      <label htmlFor="np-faixa">Para</label>
                      <select id="np-faixa" name="faixa" value={faixa} onChange={(e) => setFaixa(e.target.value)}><option value="todos">Qualquer idade</option><option value="ate8">Até 8 anos</option><option value="mais8">9 anos ou mais</option></select>
                    </>
                  )}
                  <button className="btn bloco" style={{ marginTop: 18 }}>Acrescentar à Vitrine</button>
                </Form>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
