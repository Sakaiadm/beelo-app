'use client';
// @arquivo  EscFecha.js: no computador, a tecla Esc fecha a folha aberta (Sugestões, Repetir, Horário e as outras folhas do app).
// @tipo     componente
// @usa      nada (olha o que está por cima no meio da tela; se for uma folha, aciona o botão "Voltar" dela)
// @usado-por app/(app)/layout.js
// @cuidado  vale para toda folha no padrão do app: caixa `.folha` (role="dialog") com o botão "Voltar" no cabeçalho (`.folha-cab`).
//           Folha nova nesse padrão já ganha o Esc. Tela inteira com link de voltar (ex.: Novo desafio) não fecha com Esc, de propósito.
// @decisao  T37 (testes de 03/12, Thomas): "Fechar também com Esc." Antes as folhas só fechavam pelo botão.
import { useEffect } from 'react';

// Esc faz o mesmo que tocar em "Voltar": assim cada folha decide o que acontece ao fechar (ex.: Personalizar volta para Repetir).
export default function EscFecha() {
  useEffect(() => {
    const tecla = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      // O que está por cima, bem no meio da tela? Só fecha a folha se for ela que a pessoa está vendo. Um balão de explicação
      // ou de confirmação, ou uma comemoração, por cima da folha cuidam do próprio Esc, e a folha continua aberta.
      const topo = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      const folha = topo?.closest?.('.folha[role="dialog"]');
      // Só o botão "Voltar" do cabeçalho da folha: a mesma classe é usada em botões de tirar item, e esses o Esc não aciona.
      const volta = folha?.querySelector('.folha-cab > button.folha-volta[aria-label="Voltar"]');
      if (volta) { e.preventDefault(); volta.click(); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);
  return null;
}
