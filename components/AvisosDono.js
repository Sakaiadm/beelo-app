'use client';
// @arquivo  AvisosDono.js: ao abrir o app, confere de quem são os avisos no celular deste aparelho. Não mostra nada na tela.
// @tipo     componente
// @usa      lib/aparelho
// @usado-por app/(app)/layout.js
// @regra    T7 (testes de 03/12): se o aparelho ficou no nome de outra pessoa (ela saiu e o cadastro não foi tirado), o cadastro sai,
//           para os avisos dela não aparecerem para quem entrou. Se quem entrou é quem tinha ligado os avisos aqui, eles voltam sozinhos.
// @cuidado  no máximo 1 pergunta ao servidor por dia e por pessoa (lib/aparelho.js guarda a resposta). Sem permissão de avisos, não faz nada.
import { useEffect } from 'react';
import { inscricaoPush, conferirDono } from '@/lib/aparelho';

export default function AvisosDono({ eu }) {
  useEffect(() => {
    let vivo = true;
    // Espera um instante: a abertura da tela vem primeiro.
    const t = setTimeout(async () => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const sub = await inscricaoPush();
      if (sub && vivo) await conferirDono(sub, { eu });
    }, 1500);
    return () => { vivo = false; clearTimeout(t); };
  }, [eu]);
  return null;
}
