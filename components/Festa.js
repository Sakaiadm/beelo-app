'use client';
// @arquivo  Festa.js: comemoração ao concluir tarefa (Plim no adulto, festa na criança) e ao ganhar moedas, subir de nível ou concluir jornada.
// @tipo     componente
// @usa      lib/festa
// @usado-por app/(app)/layout.js
// @cuidado  usa lib/festaAnim.js e lib/moedasAnim.js (carregados só na primeira vez); respeita "reduzir movimento" do aparelho.
import { useEffect, useRef, useState } from 'react';
import { sortearMensagem, tocarSom, proximaAnimacao, MENSAGEM_CEDO } from '@/lib/festa';
import { hojeISO } from '@/lib/util';

// Ao concluir uma tarefa (aprovado pelo Thomas em 25/11):
// - adulto: "Plim" e o check de sempre; no fim do dia, o quadro azul brilha, o símbolo do beelo se desenha
//   ("Tudo feito por enquanto", som Cristal) e, com 2 ou mais dias seguidos, a linha da sequência anda até hoje.
// - criança: "Escadinha", a abelha Mel leva a estrela até o quadro do dia e a mensagem alegre;
//   no fim do dia, o pote de mel enche (Caixinha de música) e depois os favos da semana (Varinha de brilho).
// @regra a festa grande do dia toca no máximo 1x por dia; nas repetições, só a comemoração pequena e "Tudo feito por enquanto".
// As animações ficam em lib/festaAnim.js e só são carregadas na primeira comemoração.
// Jeito Calmo (criança): mesma comemoração, com som suave e mensagem mais curta.
export default function Festa({ crianca, calmo = false, nome }) {
  const [msg, setMsg] = useState(null);
  const tempo = useRef(null);
  useEffect(() => {
    const ouvir = async (e) => {
      const { ultima: ultimaTarefa, x, y, dia } = e.detail || {};
      // Festa grande do dia no máximo 1x por dia (por aparelho); nas repetições, só a comemoração pequena + aviso leve.
      const chave = `beelo-festa-dia-${hojeISO()}`;
      let jaFez = false;
      try { jaFez = !!ultimaTarefa && localStorage.getItem(chave) === '1'; if (ultimaTarefa) localStorage.setItem(chave, '1'); } catch {}
      const cedo = jaFez;
      const ultima = ultimaTarefa && !cedo;
      tocarSom(crianca ? (calmo ? 'suave' : proximaAnimacao().som) : 'plim');
      const A = await import('@/lib/festaAnim');
      if (cedo) {
        if (crianca) A.marcarCrianca({ x, y });
        setMsg({ ...MENSAGEM_CEDO, id: Date.now() });
        clearTimeout(tempo.current);
        tempo.current = setTimeout(() => setMsg(null), 3400);
        return;
      }
      if (!crianca) { if (ultima) A.diaCompletoAdulto(dia); return; }
      if (ultima) { A.diaCompletoCrianca(dia); return; }
      A.marcarCrianca({ x, y });
      setMsg({ titulo: sortearMensagem(nome), sub: 'Mais uma estrela no seu dia.', id: Date.now() });
      clearTimeout(tempo.current);
      tempo.current = setTimeout(() => setMsg(null), calmo ? 1800 : 3400);
    };
    // Moedas, nível e jornada (aprovado pelo Thomas em 29/11): quem credita chama ganharMoedas / subiuNivel /
    // jornadaConcluida de lib/festa.js; aqui só escolhemos a versão: criança com a Mel, Jeito Calmo ou adolescente/adulto.
    const perfil = { crianca, calmo };
    const anim = (tipo) => async (e) => { const B = await import('@/lib/moedasAnim'); const d = e.detail || {};
      if (tipo === 'moedas') B.moedas(d.n, perfil, d.de); else if (tipo === 'nivel') B.nivel(d, perfil); else B.jornada(d, perfil); };
    const oMoedas = anim('moedas'), oNivel = anim('nivel'), oJornada = anim('jornada');
    window.addEventListener('ra-festa', ouvir);
    window.addEventListener('ra-moedas', oMoedas); window.addEventListener('ra-nivel', oNivel); window.addEventListener('ra-jornada', oJornada);
    return () => {
      window.removeEventListener('ra-festa', ouvir); clearTimeout(tempo.current);
      window.removeEventListener('ra-moedas', oMoedas); window.removeEventListener('ra-nivel', oNivel); window.removeEventListener('ra-jornada', oJornada);
    };
  }, [crianca, calmo, nome]);
  return msg && (
    <div className="festa-msg" role="status" key={msg.id} onClick={() => setMsg(null)}>
      <svg width="40" height="40" viewBox="0 0 24 24" fill="#f5b82e" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
      <div><b>{msg.titulo}</b><small>{msg.sub}</small></div>
    </div>
  );
}
