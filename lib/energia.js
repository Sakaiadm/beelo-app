// @arquivo  energia.js: contas e cores da barra de energia do dia (tracinhos), usadas no cartão do desafio e no cabeçalho do Hoje.
// @tipo     biblioteca (sem banco; serve no servidor e no navegador)
// @usa      nada
// @usado-por components/BarraEnergia.js, app/(app)/hoje/page.js
// @cuidado  as cores e a conta da meta precisam ser as mesmas nos dois lugares, por isso moram aqui.

export const VERDE_ENERGIA = '#1fa855';
export const MAX_TRACINHOS = 10;

// @regra meta do dia = pct% das tarefas (arredonda para cima), no mínimo 1.
export const metaDoDia = (n, pct = 80) => Math.max(1, Math.ceil((n * pct) / 100));

// @regra cor pela posição do tracinho: até 25% vermelho, 40% laranja, 55% amarelo, 70% verde-claro, depois verde (com 6+ tracinhos, de dois em dois).
export const corCedo = (i, seg) => {
  const passo = seg >= 6 ? 2 : 1, G = Math.ceil(seg / passo), q = (Math.floor(i / passo) + 1) / G;
  return q <= 0.25 ? '#e23d3d' : q <= 0.4 ? '#ff7a00' : q <= 0.55 ? '#ffc400' : q <= 0.7 ? '#8fd14f' : VERDE_ENERGIA;
};

// Tracinhos do dia só pelos números (f feitas de n), sem a trava guardada no aparelho.
export function tracinhos(f, n, pct = 100) {
  const meta = metaDoDia(n, pct);
  const seg = Math.min(meta, MAX_TRACINHOS);
  const cheia = f >= meta;
  const on = cheia ? seg : Math.floor((Math.min(f, meta) / meta) * seg);
  return { meta, seg, cheia, on, feitas: Math.min(f, meta) };
}
