-- 0009: nome "Millenio" sem acento
--   - nome da empresa passa a ser "Millenio Mobilidade"
--   - o desconto no saldo passa a dizer "parte da Millenio" (e o extrato antigo é ajustado)
-- Pode ser rodado mais de uma vez sem problema.

update empresas set nome = 'Millenio Mobilidade' where slug = 'millenio';

create or replace function finalizar_corrida(p_corrida uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
  e empresas%rowtype;
  v_desconto numeric(10,2);
begin
  update corridas set status = 'concluida', concluida_em = now()
  where id = p_corrida and motorista_id = auth.uid() and status = 'em_andamento'
  returning * into c;
  if not found then raise exception 'Corrida não pode ser finalizada'; end if;

  update motoristas set ultima_corrida_em = now() where perfil_id = c.motorista_id;

  select * into e from empresas where id = c.empresa_id;
  v_desconto := coalesce(c.valor_millenio, 0);
  if e.controle_saldo and v_desconto > 0 then
    perform lancar_movimentacao(c.motorista_id, 'corrida', -v_desconto,
                                'Corrida ' || c.protocolo || ' · parte da Millenio', c.id);
  end if;
end;
$$;

update movimentacoes_saldo set descricao = replace(descricao, 'Millenio', 'Millenio')
where descricao like '%Millenio%';
