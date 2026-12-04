'use client';
// @arquivo  Lembrar.js: grava neste aparelho a escolha que a pessoa está usando (visão, pessoa, período), para a tela abrir assim da próxima vez.
// @tipo     componente
// @usa      lib/lembrar.js (quem lê)
// @usado-por app/(app)/agenda/page.js, app/(app)/relatorios/page.js, app/(app)/hoje/page.js, app/(app)/desafios/premios/page.js
// @decisao  04/12 Thomas (N9 a N12): o app lembra a última visão e pessoa. Cookie só do aparelho, 1 ano, sem dado sensível. Com `conta`, também soma 1 aberta
//           para a pessoa (a faixa de nomes sobe quem a pessoa mais abre, N11).
import { useEffect } from 'react';

const UM_ANO = 60 * 60 * 24 * 365;
const grava = (nome, valor) => { document.cookie = `lembra_${nome}=${encodeURIComponent(valor)}; path=/; max-age=${UM_ANO}; samesite=lax`; };
const le = (nome) => { const m = document.cookie.split('; ').find((c) => c.startsWith(`lembra_${nome}=`)); try { return m ? decodeURIComponent(m.split('=')[1]) : ''; } catch { return ''; } };

export default function Lembrar({ nome, valor, conta }) {
  useEffect(() => {
    grava(nome, valor);
    if (conta) {
      // @regra "id.n_id.n": quantas vezes cada pessoa foi aberta (só os 12 mais abertos, para o cookie ficar pequeno).
      const mapa = Object.fromEntries(le(nome + '_n').split('_').filter(Boolean).map((p) => p.split('.')));
      mapa[conta] = (Number(mapa[conta]) || 0) + 1;
      grava(nome + '_n', Object.entries(mapa).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k}.${n}`).join('_'));
    }
  }, [nome, valor, conta]);
  return null;
}
