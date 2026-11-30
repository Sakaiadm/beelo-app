-- @migracao 0041: o lembrete "fulano está esperando o prêmio" passa a respeitar a chave dos desafios (desafios_beta).
-- @altera   ra_gerar_lembretes (só o trecho do prêmio esperando; o resto da função fica igual)
-- @regra    Thomas 30/11: com "Desafios, Mural e Vitrine" desligados, nenhum aviso de prêmio sai.
-- @cuidado  Edita a função existente (0027) por troca de texto, em vez de copiar ela inteira. Se o texto já foi trocado
--           ou não for achado, não faz nada e avisa. Seguro rodar de novo.
do $$
declare v_def text; v_novo text;
        v_velho text := 'where p.status = ''pedido'' and p.lembrado_em is null and p.criado_em < now() - interval ''3 days''';
begin
  v_def := pg_get_functiondef('public.ra_gerar_lembretes()'::regprocedure);
  if position('desafios_beta' in v_def) > 0 then
    raise notice '0041: já aplicada, nada a fazer.'; return;
  end if;
  if position(v_velho in v_def) = 0 then
    raise exception '0041: trecho do prêmio esperando não encontrado em ra_gerar_lembretes. Nada foi alterado.';
  end if;
  v_novo := replace(v_def, v_velho, v_velho || ' and coalesce((select f.desafios_beta from public.ra_familias f where f.id = p.familia_id), false)');
  execute v_novo;
end $$;
revoke execute on function public.ra_gerar_lembretes() from public, anon, authenticated;
notify pgrst, 'reload schema';
