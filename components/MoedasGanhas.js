'use client';
// @arquivo  MoedasGanhas.js: liga a festa das moedas (lib/moedasAnim.js) ao saldo de verdade.
// @tipo     componente (cliente, não desenha nada)
// @usa      lib/festa (ganharMoedas)
// @usado-por app/(app)/hoje/page.js
// @regra    as moedas são creditadas no banco (ra_moedas_atualizar, ao abrir a tela). Aqui guardamos no aparelho o
//           último saldo "visto"; quando o saldo de agora é maior, a diferença vira a festa das moedas (+N).
// @cuidado  na primeira vez em um aparelho só guarda o saldo (sem festa). Se o saldo cair (troca de prêmio), só guarda.
//           Espera um pouco para não brigar com a comemoração da tarefa (estrela da Mel), que vem antes.
// @decisao  29/11 Thomas viu no celular que as animações novas não apareciam: elas existiam, mas nada as chamava.
import { useEffect } from 'react';
import { ganharMoedas } from '@/lib/festa';

export default function MoedasGanhas({ quem, saldo }) {
  useEffect(() => {
    if (!quem || !Number.isFinite(saldo)) return;
    const chave = `beelo-moedas-visto-${quem}`;
    let antes = null;
    try { const v = parseInt(localStorage.getItem(chave) || '', 10); if (Number.isFinite(v)) antes = v; localStorage.setItem(chave, String(saldo)); } catch { return; }
    if (antes == null || saldo <= antes) return;
    const t = setTimeout(() => ganharMoedas(saldo - antes), 1600);
    return () => clearTimeout(t);
  }, [quem, saldo]);
  return null;
}
