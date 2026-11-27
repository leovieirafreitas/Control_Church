-- =========================================================
-- Registro de envios do WhatsApp (envio em massa para voluntários)
-- Cada mensagem enviada (ou que falhou) fica registrada: para quem, qual modelo e a hora.
-- Assim a tela do Envio em Massa mostra quem já recebeu hoje e continua de onde parou,
-- e um segundo envio do mesmo modelo no mesmo dia pula quem já recebeu.
-- Quem grava é a função 'whatsapp' (servidor). A equipe logada só lê.
-- =========================================================
create table if not exists public.whatsapp_envios (
  id           uuid primary key default gen_random_uuid(),
  church_id    uuid,
  volunteer_id uuid,
  numero       text,
  modelo       text not null default '',
  job_id       uuid,
  status       text not null check (status in ('enviado', 'falhou', 'pulado')),
  erro         text,
  enviado_em   timestamptz not null default now()
);
create index if not exists whatsapp_envios_dia_idx on public.whatsapp_envios (church_id, enviado_em desc);
create index if not exists whatsapp_envios_vol_idx on public.whatsapp_envios (volunteer_id, modelo, enviado_em desc);

alter table public.whatsapp_envios enable row level security;
revoke all on public.whatsapp_envios from anon;
revoke insert, update, delete on public.whatsapp_envios from authenticated;
grant select on public.whatsapp_envios to authenticated;
drop policy if exists "equipe lê envios" on public.whatsapp_envios;
create policy "equipe lê envios" on public.whatsapp_envios for select to authenticated using (true);

-- guarda 90 dias de histórico
select cron.schedule('limpa-envios-whatsapp', '30 3 * * *',
  $$delete from public.whatsapp_envios where enviado_em < now() - interval '90 days'$$)
where not exists (select 1 from cron.job where jobname = 'limpa-envios-whatsapp');
