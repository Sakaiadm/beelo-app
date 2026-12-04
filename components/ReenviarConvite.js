'use client';
// @arquivo  ReenviarConvite.js: botão de reenviar convite por e-mail.
// @tipo     componente
// @usa      ./Form, app/acoes
// @usado-por app/(app)/config/pessoas/page.js, app/(app)/config/familias/[id]/page.js, components/PessoaForm.js
import Form from './Form';
import { reenviarConvite } from '@/app/acoes';

// Botão "Reenviar convite" (ou "Enviar convite"), com a resposta logo embaixo.
// - familia: só o administrador geral usa, para convidar o Responsável de um grupo que não é o dele (T17, testes de 03/12).
export default function ReenviarConvite({ id, familia, rotulo = 'Reenviar convite', classe = 'btn sec peq' }) {
  return (
    <Form acao={reenviarConvite}>
      <input type="hidden" name="id" value={id} />
      {familia && <input type="hidden" name="familia" value={familia} />}
      <button className={classe}>{rotulo}</button>
    </Form>
  );
}
