'use client';
// @arquivo  MenuUsuario.js: botão com o nome no topo: perfil, ajuda, modo escuro, sair.
// @tipo     componente
// @usa      ./Icone, ./Balao (confirmação de sair, no balão padrão desde 04/12), lib/contas, lib/aparelho, ./Reportar (item "Reportar ou sugerir" e print da tela)
// @usado-por app/(app)/layout.js
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Balao from './Balao';
import Icone from './Icone';
import Reportar, { capturarTela } from './Reportar';
import { lerContas, trocaLigada, proxima, trocarPara, limparContas, uidAtual } from '@/lib/contas';
import { inscricaoPush, esquecerConferencia } from '@/lib/aparelho';

// Botão com o nome da pessoa no topo. Abre: Meu perfil, Ajuda, Modo escuro e Sair (Raio-X U67).
// Sair pergunta antes (U68).
// Troca de conta (só teste, só quem guardou contas neste aparelho): 2 toques rápidos no ícone giram para a próxima conta; a lista no menu pula direto para uma.
export default function MenuUsuario({ nome, familia, cadastros, relato, eu, children }) {
  const [contas, setContas] = useState([]);
  const ultimo = useRef(0);
  const [uid, setUid] = useState(null);
  const [aberto, setAberto] = useState(false);
  const [escuro, setEscuro] = useState(false);
  const [sair, setSair] = useState(false);
  const [relatar, setRelatar] = useState(false);
  const [print, setPrint] = useState(null);
  const raiz = useRef(null);
  const aparelho = useRef(null); // promessa com o endereço de avisos deste aparelho (para o Sair)

  useEffect(() => { setContas(trocaLigada() ? lerContas() : []); uidAtual().then(setUid).catch(() => {}); }, [aberto]);
  useEffect(() => {
    if (!aberto) return;
    const el = document.documentElement;
    setEscuro((el.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro')) === 'escuro');
    const fora = (e) => { if (raiz.current && !raiz.current.contains(e.target)) setAberto(false); };
    const esc = (e) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  function alternar() {
    const novo = escuro ? 'claro' : 'escuro';
    document.documentElement.dataset.theme = novo;
    document.cookie = `tema=${novo}; path=/; max-age=31536000; samesite=lax`;
    setEscuro(!escuro);
  }

  // @regra T7 (testes de 03/12): ao sair, o aparelho sai do cadastro de avisos. O endereço dele vai junto no formulário do Sair
  // (app/auth/sair/route.js tira antes de encerrar a sessão). Já começa a buscar quando a pergunta "Sair?" abre.
  const enderecoAvisos = () => inscricaoPush().then((s) => s?.endpoint || '').catch(() => '');
  function pedirSair() { aparelho.current = enderecoAvisos(); setSair(true); }
  async function aoSair(e) {
    e.preventDefault();
    const f = e.currentTarget;
    limparContas(); esquecerConferencia();
    // Espera o endereço por no máximo 1,5 s: o Sair nunca fica preso por causa dos avisos.
    const end = await Promise.race([aparelho.current || enderecoAvisos(), new Promise((ok) => setTimeout(() => ok(''), 1500))]);
    if (end && f.elements.aparelho) f.elements.aparelho.value = end;
    // O balão pode ter fechado nesse meio tempo (toque fora): o formulário volta para a página, escondido, só para ser enviado.
    if (!f.isConnected) { f.hidden = true; document.body.appendChild(f); }
    f.submit();
  }

  function toque() {
    const agora = Date.now();
    const outra = contas.length >= 2 && uid ? proxima(uid) : null;
    if (outra && agora - ultimo.current < 400) { ultimo.current = 0; setAberto(false); trocarPara(outra); return; }
    ultimo.current = agora;
    setAberto((v) => !v);
  }

  return (
    <div className="usuario" ref={raiz}>
      <button type="button" className="usuario-btn" aria-label={`Menu de ${nome}`} aria-haspopup="menu" aria-expanded={aberto} onClick={toque}>
        {children}
        <span className="usuario-nome">{nome}{familia ? <small> · {familia}</small> : null}</span>
        <span className="usuario-seta" aria-hidden="true">▾</span>
      </button>
      {aberto && (
        <div className="usuario-menu" role="menu">
          <div className="usuario-cab"><b>{nome}</b>{familia ? <small>{familia}</small> : null}</div>
          {contas.length >= 2 && eu && (
            <div role="group" aria-label="Trocar de conta">
              <small className="peq-cinza" style={{ padding: '4px 12px', display: 'block' }}>TROCAR DE CONTA</small>
              {contas.map((c) => (
                <button key={c.id} role="menuitem" type="button" onClick={() => (c.id === uid ? setAberto(false) : trocarPara(c))}>
                  <span className="avatar" style={{ width: 32, height: 32, fontSize: 13, borderRadius: '50%', background: c.cor || '#1a6fe0' }}>{(c.nome || '?')[0]}</span>
                  <span style={{ flex: 1, marginLeft: 10 }}><b>{c.nome}</b><small style={{ display: 'block', color: 'var(--cinza)' }}>{c.rotulo || c.papel}</small></span>
                  {c.id === uid && <Icone nome="check" tam={18} />}
                </button>
              ))}
            </div>
          )}
          {cadastros && <Link role="menuitem" href="/config" prefetch={false} onClick={() => setAberto(false)}>Cadastros</Link>}
          <Link role="menuitem" href="/perfil" prefetch={false} onClick={() => setAberto(false)}>Meu perfil</Link>
          <Link role="menuitem" href="/ajuda" prefetch={false} onClick={() => setAberto(false)}>Ajuda</Link>
          {relato && <button role="menuitem" type="button" onClick={async () => { setAberto(false); await new Promise((r) => setTimeout(r, 120)); setPrint(await capturarTela()); setRelatar(true); }}>Reportar ou sugerir<Icone nome="fala" tam={18} /></button>}
          <button role="menuitem" type="button" onClick={alternar}>Modo escuro<span className={`chave ${escuro ? 'on' : ''}`} aria-hidden="true" /></button>
          <button role="menuitem" type="button" className="sair" onClick={() => { setAberto(false); pedirSair(); }}><Icone nome="sair" tam={18} /> Sair</button>
        </div>
      )}
      {/* @decisao 04/12 Thomas: sair pergunta no mesmo balão das outras confirmações. Vai direto no <body> (portal)
          para ficar por cima do menu de baixo; o formulário inteiro vai junto, então o "Sim, sair" envia normalmente. */}
      {sair && createPortal(
        <form action="/auth/sair" method="post" onSubmit={aoSair}>
          {/* @regra T7: o endereço de avisos deste aparelho vai junto (aoSair preenche antes de enviar). */}
          <input type="hidden" name="aparelho" defaultValue="" />
          <Balao aoFechar={() => setSair(false)} icone="sair" titulo="Sair do beelo?" pergunta="Você sai da conta neste aparelho. Para voltar, é só entrar de novo." sim="Sim, sair" />
        </form>, document.body)}
      {relato && <Reportar {...relato} aberto={relatar} setAberto={setRelatar} print={print} setPrint={setPrint} />}
    </div>
  );
}
