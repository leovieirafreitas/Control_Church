-- =========================================================
-- Área do visitante: entrar com e-mail + código para responder a pesquisa
--
-- Como funciona:
--   1. O visitante abre o link da pesquisa que recebeu no WhatsApp
--      (/pesquisa/<igreja>?visitor_id=<id>) e digita o e-mail.
--   2. O banco gera um código de 6 números, guarda só o "hash" e manda o código
--      por e-mail pelo Resend. Vale por 10 minutos e só uma vez.
--   3. Com o código certo, o visitante entra (sessão de 90 dias). O e-mail fica salvo
--      no cadastro do visitante que veio pelo link. Não precisa de aprovação.
--   4. A pesquisa só é gravada com a sessão do visitante (uma resposta por visitante).
--
-- IMPORTANTE: o visitante NÃO vira conta do login do sistema (Supabase Auth). Lá,
-- qualquer conta logada é da equipe e vê tudo. Aqui é uma entrada separada, que só
-- deixa responder a própria pesquisa.
--
-- Depende da PARTE A de seguranca-fase2.sql (pub_ip, pub_limite_ok, pub_tentativas).
-- A chave do Resend fica no cofre do banco ('resend_api_key'); nunca no código.
--
-- PARTE 1: acrescenta (pode rodar com o sistema antigo no ar).
-- PARTE 2 (no fim): fecha a gravação direta da pesquisa. Rodar JUNTO com a PARTE B
-- de seguranca-fase2.sql, logo depois de publicar o sistema novo.
-- =========================================================

-- ===================== PARTE 1 =====================
begin;

alter table public.visitors  add column if not exists email text;
alter table public.feedbacks add column if not exists email text;

-- códigos por e-mail
create table if not exists public.visitante_codigos (
  email           text primary key check (email = lower(email)),
  code_hash       text,
  code_expires_at timestamptz,
  failed_attempts int not null default 0,
  locked_until    timestamptz,
  updated_at      timestamptz not null default now()
);

-- sessões do visitante (o navegador guarda só o token; aqui fica o hash)
create table if not exists public.visitante_sessoes (
  token_hash text primary key,
  email      text not null,
  visitor_id uuid references public.visitors (id) on delete set null,
  church_id  uuid,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists visitante_sessoes_email_idx on public.visitante_sessoes (email);

revoke all on public.visitante_codigos, public.visitante_sessoes from public, anon, authenticated;
alter table public.visitante_codigos enable row level security;
alter table public.visitante_sessoes enable row level security;

-- ---------- ajudantes (ninguém de fora chama) ----------
create or replace function public.visitante_hash(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(coalesce(p, ''), 'sha256'), 'hex');
$$;
revoke all on function public.visitante_hash(text) from public, anon, authenticated;

-- sessão válida -> linha da sessão
create or replace function public.visitante_da_sessao(p_token text)
returns public.visitante_sessoes
language sql
stable
security definer
set search_path = ''
as $$
  select s.* from public.visitante_sessoes s
   where s.token_hash = public.visitante_hash(p_token)
     and s.expires_at > now();
$$;
revoke all on function public.visitante_da_sessao(text) from public, anon, authenticated;

-- ---------- 1) pedir o código ----------
-- Respostas: ok | email | aguarde (wait) | muitos_pedidos | bloqueado | envio
create or replace function public.pub_visitante_pedir_codigo(p_email text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_row    public.visitante_codigos;
  v_ip     text := public.pub_ip();
  v_code   text;
  v_key    text;
  v_body   text;
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(v_email) > 254 then
    return json_build_object('ok', false, 'error', 'email');
  end if;

  select * into v_row from public.visitante_codigos c where c.email = v_email for update;
  if v_row.locked_until is not null and v_row.locked_until > now() then
    return json_build_object('ok', false, 'error', 'bloqueado');
  end if;
  -- um código por minuto para o mesmo e-mail
  if v_row.code_hash is not null and v_row.updated_at > now() - interval '60 seconds' then
    return json_build_object('ok', false, 'error', 'aguarde',
      'wait', greatest(1, ceil(60 - extract(epoch from now() - v_row.updated_at)))::int);
  end if;

  -- limites: mesmo e-mail 5 por 10 min / 10 por dia; mesma rede 40 por 10 min / 300 por dia;
  -- todos juntos 400 por dia (protege a cota do Resend)
  if not public.pub_limite_ok('visitante_codigo_email', v_email, 5, 10)
     or not public.pub_limite_ok('visitante_codigo_ip', v_ip, 40, 300)
     or not public.pub_limite_ok('visitante_codigo_total', 'todos', 200, 400) then
    return json_build_object('ok', false, 'error', 'muitos_pedidos');
  end if;

  select s.decrypted_secret into v_key from vault.decrypted_secrets s where s.name = 'resend_api_key' limit 1;
  if v_key is null then
    return json_build_object('ok', false, 'error', 'envio');
  end if;

  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into public.visitante_codigos (email, code_hash, code_expires_at, failed_attempts, locked_until, updated_at)
  values (v_email, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), now() + interval '10 minutes', 0, null, now())
  on conflict (email) do update
    set code_hash = excluded.code_hash, code_expires_at = excluded.code_expires_at,
        failed_attempts = 0, locked_until = null, updated_at = now();

  v_body := '<div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">'
    || '<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:36px 32px;color:#111111;">'
    || '<img src="https://chamachurch.com.br/assets/img/logo-preto.png" alt="Chama Church" height="44" style="display:block;height:44px;width:auto;margin:0 auto 24px;border:0;">'
    || '<p style="font-size:16px;line-height:24px;margin:0;">Olá! Use este código para responder a pesquisa da Chama Church:</p>'
    || '<p style="margin:24px 0;text-align:center;"><span style="display:inline-block;font-family:''Courier New'',Courier,monospace;font-size:36px;line-height:44px;font-weight:700;letter-spacing:10px;color:#111111;background:#f4f4f5;border-radius:12px;padding:14px 18px 14px 28px;">'
    || v_code || '</span></p>'
    || '<p style="font-size:14px;line-height:22px;color:#555555;margin:0;">O código vale por 10 minutos e só pode ser usado uma vez.<br>Se não foi você que pediu, é só ignorar este e-mail.</p>'
    || '</div><p style="text-align:center;font-size:12px;line-height:18px;color:#888888;margin:16px 0 0;">Chama Church · Manaus/AM</p></div>';

  -- envio pelo Resend (fila do pg_net; a resposta não espera o envio)
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object(
      'from', 'Chama Church <nao-responda@chamachurch.com.br>',
      'to', jsonb_build_array(v_email),
      'subject', 'Seu código de acesso: ' || v_code,
      'html', v_body,
      'text', E'Olá! Use este código para responder a pesquisa da Chama Church:\n\n' || v_code
              || E'\n\nO código vale por 10 minutos e só pode ser usado uma vez.\nSe não foi você que pediu, é só ignorar este e-mail.\n\nChama Church · Manaus/AM'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    timeout_milliseconds := 10000
  );
  return json_build_object('ok', true);
end;
$$;

-- ---------- 2) entrar com o código ----------
-- p_visitor: o visitor_id que veio no link (opcional). O e-mail fica salvo no cadastro desse visitante.
-- Respostas: ok (token, first_name, ja_respondeu) | invalido | expirado | bloqueado | muitas_tentativas
create or replace function public.pub_visitante_entrar(p_email text, p_code text, p_visitor uuid default null)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email   text := lower(btrim(coalesce(p_email, '')));
  v_code    text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  v_ip      text := public.pub_ip();
  v_row     public.visitante_codigos;
  v_vis     public.visitors;
  v_token   text;
  v_first   text;
  v_existe  boolean;
begin
  -- mesma rede com muitos códigos errados: espera 15 min
  if v_ip is not null and (select count(*) from public.pub_tentativas t
       where t.acao = 'visitante_erro_ip' and t.chave = v_ip and t.criado_em > now() - interval '15 minutes') >= 20 then
    return json_build_object('ok', false, 'error', 'muitas_tentativas');
  end if;

  select * into v_row from public.visitante_codigos c where c.email = v_email for update;
  v_existe := found;
  if v_existe and v_row.locked_until is not null then
    if v_row.locked_until > now() then
      return json_build_object('ok', false, 'error', 'bloqueado');
    end if;
    update public.visitante_codigos set failed_attempts = 0, locked_until = null where email = v_email;
    v_row.failed_attempts := 0;
  end if;

  if v_row.code_hash is null or length(v_code) <> 6 or extensions.crypt(v_code, v_row.code_hash) <> v_row.code_hash then
    if v_ip is not null then
      insert into public.pub_tentativas (acao, chave) values ('visitante_erro_ip', v_ip);
    end if;
    if v_existe then
      update public.visitante_codigos
         set failed_attempts = failed_attempts + 1,
             locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end,
             code_hash   = case when failed_attempts + 1 >= 5 then null else code_hash end
       where email = v_email;
    end if;
    return json_build_object('ok', false, 'error', 'invalido');
  end if;

  if v_row.code_expires_at is null or v_row.code_expires_at <= now() then
    update public.visitante_codigos set code_hash = null, code_expires_at = null where email = v_email;
    return json_build_object('ok', false, 'error', 'expirado');
  end if;

  -- código certo: não serve mais
  update public.visitante_codigos
     set code_hash = null, code_expires_at = null, failed_attempts = 0, locked_until = null, updated_at = now()
   where email = v_email;

  -- liga ao visitante do link (cadastrado nos últimos 60 dias); senão, ao último visitante com esse e-mail
  if p_visitor is not null then
    select * into v_vis from public.visitors v where v.id = p_visitor and v.created_at > now() - interval '60 days';
  end if;
  if v_vis.id is null then
    select * into v_vis from public.visitors v where lower(v.email) = v_email order by v.created_at desc limit 1;
  end if;
  if v_vis.id is not null and v_vis.email is null then
    update public.visitors set email = v_email where id = v_vis.id;
  end if;

  delete from public.visitante_sessoes where expires_at < now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.visitante_sessoes (token_hash, email, visitor_id, church_id, expires_at)
  values (public.visitante_hash(v_token), v_email, v_vis.id, v_vis.church_id, now() + interval '90 days');

  v_first := nullif(split_part(btrim(coalesce(v_vis.name, '')), ' ', 1), '');
  return json_build_object(
    'ok', true,
    'token', v_token,
    'first_name', v_first,
    'ja_respondeu', exists (
      select 1 from public.feedbacks f
       where (v_vis.id is not null and f.visitor_id = v_vis.id)
          or (v_vis.id is null and f.email = v_email and f.created_at > now() - interval '7 days')));
end;
$$;

-- ---------- 3) dados da sessão (ao abrir a página de novo) ----------
create or replace function public.pub_visitante_sessao(p_token text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s   public.visitante_sessoes := public.visitante_da_sessao(p_token);
  v_vis public.visitors;
begin
  if v_s.token_hash is null then
    return json_build_object('ok', false, 'error', 'sessao');
  end if;
  if v_s.visitor_id is not null then
    select * into v_vis from public.visitors v where v.id = v_s.visitor_id;
  end if;
  return json_build_object(
    'ok', true,
    'email', v_s.email,
    -- a página compara com o visitor_id do link: se for de outra pessoa, pede o e-mail de novo
    'visitor_id', v_s.visitor_id,
    'first_name', nullif(split_part(btrim(coalesce(v_vis.name, '')), ' ', 1), ''),
    'church_id', v_s.church_id,
    'ja_respondeu', exists (
      select 1 from public.feedbacks f
       where (v_s.visitor_id is not null and f.visitor_id = v_s.visitor_id)
          or (v_s.visitor_id is null and f.email = v_s.email and f.created_at > now() - interval '7 days')));
end;
$$;

-- ---------- 4) enviar a pesquisa (só com a sessão do visitante) ----------
-- p: { reception_rating, worship_rating, facilities_rating, program_rating, kids_ministry_rating,
--      preaching_rating, spiritual_atmosphere_rating (0 a 5; 0 = pergunta desligada), comments }
-- Respostas: ok | sessao | ja_respondeu | igreja | notas | comentario
create or replace function public.pub_visitante_feedback(p_token text, p_church uuid, p jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s       public.visitante_sessoes := public.visitante_da_sessao(p_token);
  v_church  uuid;
  v_campos  text[] := array['reception_rating','worship_rating','facilities_rating','program_rating',
                            'kids_ministry_rating','preaching_rating','spiritual_atmosphere_rating'];
  v_c       text;
  v_nota    int[] := '{}';
  v_txt     text;
  v_coment  text;
begin
  if v_s.token_hash is null then
    return json_build_object('ok', false, 'error', 'sessao');
  end if;

  -- igreja: a do visitante do link; senão a escolhida na página (precisa estar ativa)
  v_church := coalesce(v_s.church_id, p_church);
  if v_church is null or not exists (select 1 from public.churches ch where ch.id = v_church and ch.is_active is true) then
    return json_build_object('ok', false, 'error', 'igreja');
  end if;

  -- uma resposta por visitante (ou por e-mail a cada 7 dias, se não veio pelo link)
  if exists (select 1 from public.feedbacks f
              where (v_s.visitor_id is not null and f.visitor_id = v_s.visitor_id)
                 or (v_s.visitor_id is null and f.email = v_s.email and f.created_at > now() - interval '7 days')) then
    return json_build_object('ok', false, 'error', 'ja_respondeu');
  end if;

  if p is null or jsonb_typeof(p) <> 'object' then
    return json_build_object('ok', false, 'error', 'notas');
  end if;
  foreach v_c in array v_campos loop
    v_txt := coalesce(p->>v_c, '0');
    if v_txt !~ '^[0-5]$' then
      return json_build_object('ok', false, 'error', 'notas');
    end if;
    v_nota := v_nota || v_txt::int;
  end loop;
  if (select count(*) from unnest(v_nota) n where n > 0) = 0 then
    return json_build_object('ok', false, 'error', 'notas');
  end if;

  v_coment := nullif(btrim(coalesce(p->>'comments', '')), '');
  if v_coment is not null and char_length(v_coment) > 2000 then
    return json_build_object('ok', false, 'error', 'comentario');
  end if;

  insert into public.feedbacks (church_id, reception_rating, worship_rating, facilities_rating, program_rating,
                                kids_ministry_rating, preaching_rating, spiritual_atmosphere_rating, comments, visitor_id, email)
  values (v_church, v_nota[1], v_nota[2], v_nota[3], v_nota[4], v_nota[5], v_nota[6], v_nota[7], v_coment, v_s.visitor_id, v_s.email);
  return json_build_object('ok', true);
end;
$$;

-- ---------- 5) sair ----------
create or replace function public.pub_visitante_sair(p_token text)
returns json
language sql
security definer
set search_path = ''
as $$
  delete from public.visitante_sessoes where token_hash = public.visitante_hash(p_token);
  select json_build_object('ok', true);
$$;

revoke all on function public.pub_visitante_pedir_codigo(text) from public;
revoke all on function public.pub_visitante_entrar(text, text, uuid) from public;
revoke all on function public.pub_visitante_sessao(text) from public;
revoke all on function public.pub_visitante_feedback(text, uuid, jsonb) from public;
revoke all on function public.pub_visitante_sair(text) from public;
grant execute on function public.pub_visitante_pedir_codigo(text) to anon, authenticated;
grant execute on function public.pub_visitante_entrar(text, text, uuid) to anon, authenticated;
grant execute on function public.pub_visitante_sessao(text) to anon, authenticated;
grant execute on function public.pub_visitante_feedback(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.pub_visitante_sair(text) to anon, authenticated;

commit;

-- ===================== PARTE 2 (rodar junto com a PARTE B, depois de publicar) =====================
-- A pesquisa passa a ser gravada só pela função acima (com a sessão do visitante).
-- begin;
-- drop policy if exists "Allow public insert to feedbacks" on public.feedbacks;
-- drop policy if exists "Enable insert for all users" on public.feedbacks;
-- revoke insert on public.feedbacks from anon;
-- commit;
--
-- DESFAZER a PARTE 2:
-- create policy "Enable insert for all users" on public.feedbacks for insert to public with check (true);
-- grant insert on public.feedbacks to anon;
