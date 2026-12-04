-- @migracao 0046: a tarefa de chegada e a de tempo de tela não são mais concluídas como tarefa comum (teste de 03/12: T27).
-- @altera   ra_concluir2 (1 troca de texto: recusa a tarefa de chegada e a de tempo de tela)
-- @decisao  03/12 Thomas (relatório dos testes, "pode tocar"): T27 recusar no banco. Chamando o banco direto, uma chegada
--           virava "Lia concluiu: Chegar na natação", sem a hora da chegada e sem a regra de valer só no próprio dia.
-- @regra    Chegada só fica pronta por ra_cheguei (botão "Cheguei" ou "Tudo certo"). A tarefa "Lançar o tempo de tela" só fica
--           pronta quando o tempo é lançado (gatilho ra_tg_tela_conclui). O app nunca chamou ra_concluir2 para essas duas:
--           nada muda nas telas.
-- @cuidado  Pode rodar mais de uma vez. Não muda nem apaga dado nenhum das famílias.
-- @cuidado  Edita ra_concluir2 por troca de texto (como a 0041, a 0044 e a 0045), em vez de copiar a função inteira.
--           Se o trecho não for achado, para com erro e NADA é alterado. ra_concluir (antiga) chama ra_concluir2: fica coberta.
do $$
declare v_def text; v_novo text;
begin
  v_def := pg_get_functiondef('public.ra_concluir2(uuid, text, timestamptz)'::regprocedure);
  if position('Esta tarefa é de chegada' in v_def) = 0 then
    v_novo := replace(v_def,
      'select * into t from public.ra_tarefas where id = o.tarefa_id;',
      'select * into t from public.ra_tarefas where id = o.tarefa_id;' || chr(10) ||
      '  if t.especial = ''chegada'' then raise exception ''Esta tarefa é de chegada. Use o botão de chegada.''; end if;' || chr(10) ||
      '  if t.especial = ''tela'' then raise exception ''Esta tarefa fica pronta quando o tempo de tela é lançado.''; end if;');
    if v_novo = v_def then raise exception '0046: trecho não encontrado em ra_concluir2. Nada foi alterado.'; end if;
    execute v_novo;
  end if;
end $$;
