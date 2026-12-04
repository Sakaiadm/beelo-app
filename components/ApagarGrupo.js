'use client';
// @arquivo  ApagarGrupo.js: apagar um grupo/família com confirmação.
// @tipo     componente
// @usa      ./ConfirmarBotao, app/acoes
// @usado-por app/(app)/perfil/page.js
import { useState } from 'react';
import ConfirmarBotao from './ConfirmarBotao';
import { apagarGrupo } from '@/app/acoes';

// Apagar o grupo inteiro: abre o balão padrão e pede para digitar o nome do grupo (é a única confirmação com digitação,
// porque apaga tudo e não dá para desfazer). @decisao 04/12 Thomas: mesma confirmação em balão do resto do app.
export default function ApagarGrupo({ nome }) {
  const [txt, setTxt] = useState('');
  const confere = txt.trim().toLowerCase() === String(nome || '').trim().toLowerCase();
  return (
    <ConfirmarBotao acao={apagarGrupo} simples={false} rotulo="Apagar o grupo" classe="btn perigo sec"
      titulo="Apagar o grupo?" nome={nome} detalhe="Pessoas, tarefas, fotos, tempo de tela, desafios e histórico"
      pergunta="Apaga tudo do grupo e não dá para desfazer. Para guardar uma cópia, toque antes em Baixar meus dados."
      sim="Apagar para sempre" bloqueado={!confere}>
      <div>
        <label htmlFor="ag-nome">Para confirmar, digite o nome do grupo</label>
        <input id="ag-nome" name="confirmar" value={txt} onChange={(e) => setTxt(e.target.value)} autoComplete="off" />
      </div>
    </ConfirmarBotao>
  );
}
