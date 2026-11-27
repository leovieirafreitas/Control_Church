-- =========================================================
-- Boas-vindas 1 hora depois do cadastro (pedido do Leo, 27/11/2026)
-- Cada visitante recebe a mensagem de boas-vindas com o vídeo 1 hora depois do cadastro
-- (12:01 -> 13:01, 12:02 -> 13:02...). Acaba o envio por horário marcado (domingo 21:30 etc.)
-- e o intervalo configurável entre envios.
--
-- Quem envia: a função 'whatsapp' (ação welcome_due), chamada pelo banco a cada minuto.
-- Liga/desliga por igreja: church_settings.visitor_auto_send_enabled.
--
-- PARTE 1 (já pode rodar): colunas novas.
-- PARTE 2 (ATIVAR, junto com a publicação do sistema novo): cria o agendamento de 1 em 1 minuto
-- e desliga o bloco de boas-vindas por horário da função antiga visitor-automation
-- (zera os dias; o acompanhamento "o coordenador já falou com você?" continua igual).
-- =========================================================

-- ===================== PARTE 1 =====================
alter table public.visitors add column if not exists welcome_attempts int not null default 0;
alter table public.visitors add column if not exists welcome_error text;
alter table public.visitors add column if not exists welcome_sent_at timestamptz;

-- ===================== PARTE 2 (ativar) =====================
-- begin;
-- update public.church_settings set visitor_auto_send_days = '{}';
-- select cron.schedule('boas-vindas-1h', '* * * * *', $cron$
--   select net.http_post(
--     url := 'https://peaydhzdklbcjhumrrfm.supabase.co/functions/v1/whatsapp',
--     body := '{"action":"welcome_due"}'::jsonb,
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-internal-secret', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'internal_fn_secret' limit 1)),
--     timeout_milliseconds := 60000);
-- $cron$);
-- commit;
--
-- DESFAZER a PARTE 2:
-- select cron.unschedule('boas-vindas-1h');
-- update public.church_settings set visitor_auto_send_days = '{0}';
