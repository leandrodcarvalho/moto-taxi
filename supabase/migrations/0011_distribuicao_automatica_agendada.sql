-- =============================================================================
-- 0011 · Distribuição automática passa para o próximo motorista sozinha
--   - até agora, quem passava a corrida adiante quando o tempo acabava eram as telas abertas
--     (painel da central, tela do cliente e do motorista). A chamada do painel não chegava
--     a ser enviada, então a corrida ficava parada no motorista que não respondeu.
--   - agora o próprio banco confere a cada 5 segundos as ofertas vencidas e oferece a
--     corrida ao próximo motorista mais perto da origem, mesmo com todas as telas fechadas.
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Agendador do banco (pg_cron, já incluso no Supabase).
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;

-- 2) A cada 5 segundos: passa adiante as ofertas vencidas e tenta de novo as chamadas
--    que ficaram sem motorista. Rodar de novo só atualiza o agendamento (mesmo nome).
select cron.schedule('processar-ofertas', '5 seconds', $$select public.processar_ofertas()$$);

-- 3) O agendador guarda um histórico de cada execução; uma vez por dia apaga o que tiver
--    mais de 1 dia, para o banco não encher.
select cron.schedule('limpar-historico-agendador', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '1 day'$$);

-- 4) Conferência: devem aparecer as duas linhas com active = true.
select jobname, schedule, active from cron.job
 where jobname in ('processar-ofertas', 'limpar-historico-agendador');
