-- Segurança, fase 2 (27/11/2026)
--
-- O que muda:
--   * Quem NÃO está logado não consegue mais ler nem alterar dados de pessoas
--     (visitantes, voluntários, coordenadores, membros, cadastros sociais).
--   * Os formulários públicos continuam funcionando, mas agora passam por
--     "funções" do banco (pub_...). Cada função faz só uma coisa, confere os
--     dados e devolve o mínimo necessário para a tela.
--   * Coordenador que se cadastra pelo link público fica AGUARDANDO APROVAÇÃO:
--     só passa a receber visitantes depois que a equipe aprovar. Os
--     coordenadores que já existem continuam aprovados.
--   * Proteção contra robôs contada por quem envia (aparelho/rede e telefone),
--     e não mais pela igreja inteira.
--   * Nome e bairro só aceitam letras (e números, no bairro). Assim ninguém
--     usa o formulário para fazer o WhatsApp da igreja mandar links.
--   * A página /decisoes passa a exigir login (é uma tela da equipe).
--   * O aviso de "visitante sem coordenador" sai do banco para a função
--     'whatsapp' (a chave do WhatsApp não fica mais no navegador).
--
-- Pode rodar mais de uma vez sem problema.
-- Para desfazer: ver o bloco "DESFAZER" no fim do arquivo.
--
-- O arquivo tem DUAS partes (cada uma no seu begin/commit):
--   PARTE A (itens 1 a 5): só acrescenta coisas; o site atual continua funcionando.
--   PARTE B (item 6): fecha o acesso direto às tabelas para quem não está logado.
--     As páginas públicas ANTIGAS param de funcionar depois dela, e o envio em
--     massa antigo (que chama bulk-notify com a chave pública) também.
--   Ordem segura: PARTE A -> publicar o site novo e as funções novas -> PARTE B.
--   (Rodar o arquivo inteiro de uma vez também funciona, se o site novo for
--   publicado logo em seguida.)
--
-- ANTES DE APLICAR, guarde os privilégios atuais de quem não está logado
-- (o bloco DESFAZER supõe o padrão do Supabase; confira com estas consultas):
--   select table_name, privilege_type from information_schema.role_table_grants
--    where table_schema = 'public' and grantee = 'anon'
--      and table_name in ('visitors','volunteers','coordenadores','members',
--                         'social_registrations','bulk_send_jobs')
--    order by 1, 2;
--   select table_name, column_name, privilege_type from information_schema.column_privileges
--    where table_schema = 'public' and grantee = 'anon' and table_name = 'visitors';
--
-- DEPOIS DE APLICAR A PARTE A, confira se o banco enxerga o IP de quem envia
-- (é o que separa um robô dos visitantes de verdade). Faça um cadastro de teste
-- pelo formulário público e rode:
--   select acao, chave, criado_em from public.pub_tentativas
--    order by criado_em desc limit 5;
--   Na linha 'visitante_ip', a "chave" deve ser o IP do aparelho do teste
--   (muda quando você troca do Wi-Fi para o 4G). Se aparecer sempre o mesmo
--   IP para aparelhos diferentes, o limite por IP precisa ser ajustado em
--   public.pub_ip().
--
-- COORDENADORES AGUARDANDO APROVAÇÃO (enquanto a tela Coordenadores não tiver
-- o botão "Aprovar"):
--   select id, name, phone, neighborhoods, created_at
--     from public.coordenadores where not aprovado order by created_at;
--   update public.coordenadores set aprovado = true where id = '<id>';
--
-- As funções precisam ser criadas pelo usuário "postgres" (o padrão do
-- editor SQL do Supabase), porque leem o cofre (vault) e gravam nas tabelas.

-- ===========================================================================
-- PARTE A — colunas novas, coordenador automático e funções públicas
-- ===========================================================================
begin;

-- ---------------------------------------------------------------------------
-- 1) Visitantes: marca se o aviso de "sem coordenador" já foi enviado.
--    A função 'whatsapp' só avisa uma vez por visitante.
-- ---------------------------------------------------------------------------
alter table public.visitors
  add column if not exists admin_alert_sent boolean not null default false;


-- ---------------------------------------------------------------------------
-- 2) Coordenadores: aprovado ou aguardando aprovação.
--    Quem já existe (e quem a equipe cadastra pelo sistema) fica aprovado.
--    Quem se cadastra pelo link público entra como "não aprovado" e não recebe
--    visitantes automaticamente até a equipe aprovar. Isso impede que um
--    estranho se cadastre como coordenador de todos os bairros e passe a
--    receber no WhatsApp nome, telefone e bairro dos visitantes.
-- ---------------------------------------------------------------------------
alter table public.coordenadores
  add column if not exists aprovado boolean not null default true;


-- ---------------------------------------------------------------------------
-- 3) Coordenador automático pelo bairro.
--    Ao cadastrar um visitante sem coordenador, o banco procura, na mesma
--    igreja, um coordenador APROVADO que atende aquele bairro (a lista de
--    bairros do coordenador é separada por vírgulas; compara sem espaços nas
--    pontas e sem diferença de maiúsculas). Vale para o formulário público e
--    para o cadastro feito pela equipe (o sistema não escolhe mais no navegador).
--    Se mais de um coordenador atende o bairro, fica o cadastrado há mais
--    tempo (assim um cadastro novo não "rouba" os visitantes de quem já
--    atende o bairro).
-- ---------------------------------------------------------------------------
create or replace function public.visitors_escolhe_coordenador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_leader_id is null
     and new.church_id is not null
     and nullif(btrim(coalesce(new.neighborhood, '')), '') is not null then
    select c.id
      into new.assigned_leader_id
      from public.coordenadores c
     where c.church_id = new.church_id
       and c.aprovado
       and c.neighborhoods is not null
       and exists (
             select 1
               from unnest(string_to_array(c.neighborhoods, ',')) as b(nome)
              where lower(btrim(b.nome)) = lower(btrim(new.neighborhood))
           )
     order by c.created_at nulls last, c.id
     limit 1;
  end if;
  return new;
end;
$$;

revoke all on function public.visitors_escolhe_coordenador() from public, anon, authenticated;

drop trigger if exists visitors_escolhe_coordenador on public.visitors;
create trigger visitors_escolhe_coordenador
  before insert on public.visitors
  for each row
  execute function public.visitors_escolhe_coordenador();


-- ---------------------------------------------------------------------------
-- 4) Ajudantes das funções públicas (ninguém de fora usa direto).
-- ---------------------------------------------------------------------------

-- 4.1) Registro de tentativas das páginas públicas, só para contar e
--      limitar robôs. Ninguém de fora lê nem grava (sem regras = sem acesso).
--      As linhas com mais de 2 dias são apagadas sozinhas, aos poucos.
create table if not exists public.pub_tentativas (
  id         uuid primary key default gen_random_uuid(),
  acao       text not null,
  chave      text not null,
  criado_em  timestamptz not null default now()
);
create index if not exists pub_tentativas_acao_chave_criado
  on public.pub_tentativas (acao, chave, criado_em);
alter table public.pub_tentativas enable row level security;
revoke all on table public.pub_tentativas from public, anon, authenticated;


-- 4.2) IP de quem está enviando (aparelho/rede), lido dos cabeçalhos que
--      chegam ao banco. Usa primeiro o cabeçalho da Cloudflare (que a pessoa
--      não consegue falsificar) e depois o primeiro IP de x-forwarded-for.
--      Se não achar, devolve vazio e o limite por IP não é aplicado (fica só
--      o limite por telefone e o disjuntor geral).
create or replace function public.pub_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_cab  json;
  v_ip   text;
begin
  begin
    v_cab := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  if v_cab is null then
    return null;
  end if;

  v_ip := coalesce(
            nullif(btrim(v_cab->>'cf-connecting-ip'), ''),
            nullif(btrim(split_part(coalesce(v_cab->>'x-forwarded-for', ''), ',', 1)), ''));
  if v_ip is null or char_length(v_ip) > 64 then
    return null;
  end if;
  return lower(v_ip);
end;
$$;

revoke all on function public.pub_ip() from public, anon, authenticated;


-- 4.3) Confere e anota uma tentativa.
--      Devolve true se ainda está dentro do limite (e anota a tentativa) ou
--      false se passou do limite (aí não anota, e o limite volta sozinho com
--      o tempo). p_max_10min: máximo em 10 minutos; p_max_dia: máximo em 24 h.
--      Sem chave (ex.: IP desconhecido) não limita.
create or replace function public.pub_limite_ok(
  p_acao       text,
  p_chave      text,
  p_max_10min  integer,
  p_max_dia    integer)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_chave is null or p_chave = '' then
    return true;
  end if;

  if (select count(*) from public.pub_tentativas t
       where t.acao = p_acao
         and t.chave = p_chave
         and t.criado_em > now() - interval '10 minutes') >= p_max_10min
     or (select count(*) from public.pub_tentativas t
          where t.acao = p_acao
            and t.chave = p_chave
            and t.criado_em > now() - interval '1 day') >= p_max_dia then
    return false;
  end if;

  insert into public.pub_tentativas (acao, chave) values (p_acao, p_chave);

  -- Limpeza de vez em quando (cerca de 1 em cada 50 chamadas)
  if random() < 0.02 then
    delete from public.pub_tentativas t where t.criado_em < now() - interval '2 days';
  end if;

  return true;
end;
$$;

revoke all on function public.pub_limite_ok(text, text, integer, integer) from public, anon, authenticated;


-- 4.4) Nome de pessoa (ou casal) aceito pelos formulários públicos:
--      de 2 a 120 caracteres, começa com letra e só tem letras (com acento),
--      espaço e . ' ’ & , ( ) / -. Sem números, sem "www", sem ponto colado
--      em outra letra (evita links como "golpe.xyz") e no máximo 12 palavras.
--      Esse nome vai nas mensagens do WhatsApp da igreja; por isso a regra.
create or replace function public.pub_nome_ok(p text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
           char_length(p) between 2 and 120
       and p ~ '^[A-Za-zÀ-ÖØ-öø-ÿĀ-ž][A-Za-zÀ-ÖØ-öø-ÿĀ-ž .''’&,()/-]*$'
       and p !~* 'www'
       and p !~ '\.[^[:space:]]'
       and array_length(regexp_split_to_array(btrim(p), '[[:space:]]+'), 1) <= 12,
         false);
$$;

revoke all on function public.pub_nome_ok(text) from public, anon, authenticated;


-- 4.5) Bairro aceito pelos formulários públicos: de 2 a 80 caracteres, letras
--      (com acento), números (ex.: "Núcleo 10"), espaço e . ' ’ ( ) / -.
--      Sem "www" e sem ponto colado em outra letra.
create or replace function public.pub_bairro_ok(p text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
           char_length(p) between 2 and 80
       and p ~ '^[0-9A-Za-zÀ-ÖØ-öø-ÿĀ-ž][0-9A-Za-zÀ-ÖØ-öø-ÿĀ-ž .''’()/-]*$'
       and p !~* 'www'
       and p !~ '\.[^[:space:]]',
         false);
$$;

revoke all on function public.pub_bairro_ok(text) from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- 5) Funções usadas pelas páginas públicas.
--    Todas rodam com permissão do dono do banco, mas só fazem o que está
--    escrito nelas. Nenhuma devolve telefone, CPF ou outro dado pessoal.
-- ---------------------------------------------------------------------------

-- 5.1) Departamentos de uma igreja (formulário de voluntário).
--      Devolve só id e nome.
create or replace function public.pub_departments(p_church uuid)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
           json_agg(json_build_object('id', d.id, 'name', d.name) order by d.name),
           '[]'::json)
    from public.departments d
    join public.churches ch on ch.id = d.church_id and ch.is_active is true
   where d.church_id = p_church;
$$;


-- 5.2) Cadastro de visitante (formulário público).
--      Aceita só: name, phone, neighborhood, marital_status, age, church_id.
--      Devolve {ok:true} ou {ok:false, error:'<campo com problema>'} ou
--      error 'limite' (muitos cadastros seguidos do mesmo aparelho/telefone).
--      Se o visitante ficar sem coordenador, pede à função 'whatsapp' para
--      avisar a igreja (se isso falhar, o cadastro continua valendo).
create or replace function public.pub_register_visitor(p jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome      text;
  v_fone      text;
  v_digitos   text;
  v_bairro    text;
  v_civil     text;
  v_idade_txt text;
  v_idade     integer;
  v_igreja    uuid;
  v_id        uuid;
  v_lider     uuid;
  v_ip        text;
  v_segredo   text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return json_build_object('ok', false, 'error', 'dados');
  end if;

  -- Nome: só letras (regra em pub_nome_ok), de 2 a 120 caracteres
  v_nome := btrim(regexp_replace(normalize(coalesce(p->>'name', ''), NFC), '\s+', ' ', 'g'));
  if not public.pub_nome_ok(v_nome) then
    return json_build_object('ok', false, 'error', 'name');
  end if;

  -- Telefone: de 10 a 13 números (com DDD)
  v_fone := btrim(coalesce(p->>'phone', ''));
  v_digitos := regexp_replace(v_fone, '\D', '', 'g');
  if char_length(v_fone) > 30 or char_length(v_digitos) < 10 or char_length(v_digitos) > 13 then
    return json_build_object('ok', false, 'error', 'phone');
  end if;

  -- Bairro: letras e números (regra em pub_bairro_ok), até 80 caracteres
  v_bairro := nullif(btrim(regexp_replace(normalize(coalesce(p->>'neighborhood', ''), NFC), '\s+', ' ', 'g')), '');
  if v_bairro is not null and not public.pub_bairro_ok(v_bairro) then
    return json_build_object('ok', false, 'error', 'neighborhood');
  end if;

  -- Estado civil: só as opções da tela
  v_civil := nullif(btrim(normalize(coalesce(p->>'marital_status', ''), NFC)), '');
  if v_civil is not null
     and v_civil not in ('Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União Estável') then
    return json_build_object('ok', false, 'error', 'marital_status');
  end if;

  -- Idade: de 0 a 120, ou vazia
  v_idade_txt := nullif(btrim(coalesce(p->>'age', '')), '');
  if v_idade_txt is not null then
    if v_idade_txt !~ '^\d{1,3}$' then
      return json_build_object('ok', false, 'error', 'age');
    end if;
    v_idade := v_idade_txt::integer;
    if v_idade > 120 then
      return json_build_object('ok', false, 'error', 'age');
    end if;
  end if;

  -- Igreja: precisa existir e estar ativa
  if coalesce(p->>'church_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return json_build_object('ok', false, 'error', 'church_id');
  end if;
  select ch.id into v_igreja
    from public.churches ch
   where ch.id = (p->>'church_id')::uuid
     and ch.is_active is true;
  if v_igreja is null then
    return json_build_object('ok', false, 'error', 'church_id');
  end if;

  -- Clique duplo: mesma pessoa (nome + telefone) na mesma igreja há menos
  -- de 10 minutos -> considera já cadastrado e não grava de novo.
  if exists (
       select 1 from public.visitors x
        where x.church_id = v_igreja
          and x.created_at > now() - interval '10 minutes'
          and lower(x.name) = lower(v_nome)
          and regexp_replace(coalesce(x.phone, ''), '\D', '', 'g') = v_digitos
     ) then
    return json_build_object('ok', true);
  end if;

  -- Proteção contra robôs, contada por quem envia (e não pela igreja inteira):
  --   * mesmo telefone: até 5 cadastros por dia (ninguém usa o formulário
  --     para mandar mensagens repetidas para o número de outra pessoa);
  --   * mesmo aparelho/rede (IP): até 60 a cada 10 minutos e 300 por dia.
  --     O limite não é baixo porque no Wi-Fi da igreja e na internet de
  --     celular muita gente divide o mesmo IP.
  if not public.pub_limite_ok('visitante_fone', v_digitos, 5, 5) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;
  v_ip := public.pub_ip();
  if not public.pub_limite_ok('visitante_ip', v_ip, 60, 300) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- Disjuntor geral, só para enxurrada: 1000 cadastros por igreja a cada 10 minutos.
  if (select count(*) from public.visitors x
       where x.church_id = v_igreja
         and x.created_at > now() - interval '10 minutes') >= 1000 then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- Grava só os campos do formulário. Coordenador, status de acompanhamento,
  -- "aceitou Jesus" e avisos ficam com o valor padrão do banco (o coordenador
  -- é escolhido pelo gatilho do item 3).
  insert into public.visitors (name, phone, neighborhood, marital_status, age, church_id)
  values (v_nome, v_fone, v_bairro, v_civil, v_idade, v_igreja)
  returning id, assigned_leader_id into v_id, v_lider;

  -- Ficou sem coordenador: pede o aviso no WhatsApp da igreja.
  -- Qualquer erro aqui é ignorado para nunca impedir o cadastro.
  if v_lider is null then
    begin
      -- Limite de avisos: até 15 por aparelho/rede a cada 10 minutos (60 por
      -- dia) e até 60 por igreja a cada 10 minutos (400 por dia). Assim um
      -- robô não gasta os avisos dos visitantes de verdade nem faz o número
      -- da igreja disparar mensagens sem parar.
      if public.pub_limite_ok('aviso_ip', v_ip, 15, 60) then
        if public.pub_limite_ok('aviso_igreja', v_igreja::text, 60, 400) then
          select s.decrypted_secret into v_segredo
            from vault.decrypted_secrets s
           where s.name = 'internal_fn_secret'
           limit 1;

          if v_segredo is not null then
            perform net.http_post(
              url := 'https://peaydhzdklbcjhumrrfm.supabase.co/functions/v1/whatsapp',
              body := jsonb_build_object('action', 'visitor_alert', 'visitor_id', v_id),
              headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'x-internal-secret', v_segredo
              ),
              timeout_milliseconds := 15000
            );
          end if;
        end if;
      end if;
    exception when others then
      raise warning 'Aviso de visitante sem coordenador nao enviado: %', sqlerrm;
    end;
  end if;

  return json_build_object('ok', true);
end;
$$;


-- 5.3) Cadastro de voluntário (formulário público).
--      Aceita: name, contact (ou phone), department_ids, church_id.
--      CPF, e-mail e data de nascimento NÃO são aceitos aqui (o formulário
--      não pede; a equipe completa logada). Assim ninguém usa o formulário
--      para descobrir se um CPF ou e-mail já é de voluntário.
--      Só guarda departamentos que são daquela igreja.
--      Devolve {ok:true} ou {ok:false, error:'<campo>'} ou error 'limite'.
create or replace function public.pub_register_volunteer(p jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome      text;
  v_contato   text;
  v_digitos   text;
  v_igreja    uuid;
  v_deptos    uuid[] := '{}'::uuid[];
  v_partes    text[];
  v_iniciais  text;
  v_ip        text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return json_build_object('ok', false, 'error', 'dados');
  end if;

  -- Nome: só letras (regra em pub_nome_ok), de 2 a 120 caracteres
  v_nome := btrim(regexp_replace(normalize(coalesce(p->>'name', ''), NFC), '\s+', ' ', 'g'));
  if not public.pub_nome_ok(v_nome) then
    return json_build_object('ok', false, 'error', 'name');
  end if;

  -- WhatsApp: de 10 a 13 números
  v_contato := btrim(coalesce(nullif(btrim(coalesce(p->>'contact', '')), ''), p->>'phone', ''));
  v_digitos := regexp_replace(v_contato, '\D', '', 'g');
  if char_length(v_contato) > 30 or char_length(v_digitos) < 10 or char_length(v_digitos) > 13 then
    return json_build_object('ok', false, 'error', 'contact');
  end if;

  -- Igreja: precisa existir e estar ativa
  if coalesce(p->>'church_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return json_build_object('ok', false, 'error', 'church_id');
  end if;
  select ch.id into v_igreja
    from public.churches ch
   where ch.id = (p->>'church_id')::uuid
     and ch.is_active is true;
  if v_igreja is null then
    return json_build_object('ok', false, 'error', 'church_id');
  end if;

  -- Departamentos: lista de ids; ficam só os que são desta igreja
  if jsonb_typeof(p->'department_ids') = 'array' then
    if jsonb_array_length(p->'department_ids') > 50 then
      return json_build_object('ok', false, 'error', 'department_ids');
    end if;
    select coalesce(array_agg(d.id order by d.name), '{}'::uuid[])
      into v_deptos
      from public.departments d
     where d.church_id = v_igreja
       and d.id::text in (
             select lower(btrim(t.x))
               from jsonb_array_elements_text(p->'department_ids') as t(x)
           );
  elsif p->'department_ids' is not null and jsonb_typeof(p->'department_ids') <> 'null' then
    return json_build_object('ok', false, 'error', 'department_ids');
  end if;

  -- Clique duplo: mesmo nome + telefone na mesma igreja há menos de 10 minutos
  if exists (
       select 1 from public.volunteers x
        where x.church_id = v_igreja
          and x.created_at > now() - interval '10 minutes'
          and lower(x.name) = lower(v_nome)
          and regexp_replace(coalesce(x.contact, ''), '\D', '', 'g') = v_digitos
     ) then
    return json_build_object('ok', true);
  end if;

  -- Proteção contra robôs, contada por quem envia:
  --   * mesmo telefone: até 3 cadastros por dia;
  --   * mesmo aparelho/rede (IP): até 20 a cada 10 minutos e 60 por dia.
  if not public.pub_limite_ok('voluntario_fone', v_digitos, 3, 3) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;
  v_ip := public.pub_ip();
  if not public.pub_limite_ok('voluntario_ip', v_ip, 20, 60) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- Disjuntor geral, só para enxurrada: 300 cadastros por igreja a cada 10 minutos
  if (select count(*) from public.volunteers x
       where x.church_id = v_igreja
         and x.created_at > now() - interval '10 minutes') >= 300 then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- Iniciais: primeira letra do primeiro nome + primeira letra do último
  v_partes := array_remove(string_to_array(v_nome, ' '), '');
  v_iniciais := upper(
    coalesce(left(v_partes[1], 1), '') ||
    case when cardinality(v_partes) > 1 then left(v_partes[cardinality(v_partes)], 1) else '' end
  );

  insert into public.volunteers (name, contact, department_ids, initials, church_id)
  values (v_nome, v_contato, v_deptos, v_iniciais, v_igreja);

  return json_build_object('ok', true);
end;
$$;


-- 5.4) Cadastro de coordenador (formulário público).
--      Aceita: name, phone, neighborhoods (texto com bairros separados por
--      vírgula), church_id. O coordenador entra AGUARDANDO APROVAÇÃO
--      (aprovado = false) e só recebe visitantes depois que a equipe aprovar.
--      Devolve {ok:true} ou {ok:false, error:'<campo>'} ou error 'limite'.
create or replace function public.pub_register_coordinator(p jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome     text;
  v_fone     text;
  v_digitos  text;
  v_bairros  text;
  v_igreja   uuid;
  v_ip       text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return json_build_object('ok', false, 'error', 'dados');
  end if;

  -- Nome (pessoa ou casal): só letras (regra em pub_nome_ok)
  v_nome := btrim(regexp_replace(normalize(coalesce(p->>'name', ''), NFC), '\s+', ' ', 'g'));
  if not public.pub_nome_ok(v_nome) then
    return json_build_object('ok', false, 'error', 'name');
  end if;

  v_fone := btrim(coalesce(p->>'phone', ''));
  v_digitos := regexp_replace(v_fone, '\D', '', 'g');
  if char_length(v_fone) > 30 or char_length(v_digitos) < 10 or char_length(v_digitos) > 13 then
    return json_build_object('ok', false, 'error', 'phone');
  end if;

  -- Bairros: lista separada por vírgula; cada bairro segue a regra de
  -- pub_bairro_ok; no máximo 200 bairros e 4000 caracteres.
  v_bairros := btrim(regexp_replace(normalize(coalesce(p->>'neighborhoods', ''), NFC), '\s+', ' ', 'g'));
  if char_length(v_bairros) < 2 or char_length(v_bairros) > 4000
     or cardinality(string_to_array(v_bairros, ',')) > 200
     or exists (
          select 1
            from unnest(string_to_array(v_bairros, ',')) as b(nome)
           where not public.pub_bairro_ok(btrim(b.nome))
        ) then
    return json_build_object('ok', false, 'error', 'neighborhoods');
  end if;

  if coalesce(p->>'church_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return json_build_object('ok', false, 'error', 'church_id');
  end if;
  select ch.id into v_igreja
    from public.churches ch
   where ch.id = (p->>'church_id')::uuid
     and ch.is_active is true;
  if v_igreja is null then
    return json_build_object('ok', false, 'error', 'church_id');
  end if;

  -- Clique duplo
  if exists (
       select 1 from public.coordenadores x
        where x.church_id = v_igreja
          and x.created_at > now() - interval '10 minutes'
          and lower(x.name) = lower(v_nome)
          and regexp_replace(coalesce(x.phone, ''), '\D', '', 'g') = v_digitos
     ) then
    return json_build_object('ok', true);
  end if;

  -- Proteção contra robôs, contada por quem envia:
  --   * mesmo telefone: até 3 cadastros por dia;
  --   * mesmo aparelho/rede (IP): até 10 a cada 10 minutos e 30 por dia.
  if not public.pub_limite_ok('coordenador_fone', v_digitos, 3, 3) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;
  v_ip := public.pub_ip();
  if not public.pub_limite_ok('coordenador_ip', v_ip, 10, 30) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- Disjuntor geral, só para enxurrada: 100 cadastros por igreja a cada 10 minutos
  if (select count(*) from public.coordenadores x
       where x.church_id = v_igreja
         and x.created_at > now() - interval '10 minutes') >= 100 then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  insert into public.coordenadores (name, phone, neighborhoods, church_id, aprovado)
  values (v_nome, v_fone, v_bairros, v_igreja, false);

  return json_build_object('ok', true);
end;
$$;


-- 5.5) Página /confirmar/:id — dados mínimos do visitante.
--      Só o primeiro nome, o nome do coordenador e a situação da resposta.
--      O link vale para visitantes cadastrados nos últimos 30 dias (a
--      pergunta é enviada na primeira semana).
create or replace function public.pub_visitor_confirmation(p_id uuid)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
           (select json_build_object(
                     'ok', true,
                     'first_name', split_part(btrim(v.name), ' ', 1),
                     'coordinator_name', c.name,
                     'followup_status', v.followup_status)
              from public.visitors v
              left join public.coordenadores c on c.id = v.assigned_leader_id
             where v.id = p_id
               and v.created_at > now() - interval '30 days'),
           json_build_object('ok', false, 'error', 'nao_encontrado'));
$$;


-- 5.6) Página /confirmar/:id — grava a resposta do visitante.
--      'yes' -> 'confirmed'; 'no' -> 'denied'. Só grava se ainda não respondeu
--      e se o visitante foi cadastrado nos últimos 30 dias.
create or replace function public.pub_visitor_confirm(p_id uuid, p_answer text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo   text;
  v_atual  text;
begin
  if p_answer = 'yes' then
    v_novo := 'confirmed';
  elsif p_answer = 'no' then
    v_novo := 'denied';
  else
    return json_build_object('ok', false, 'error', 'resposta');
  end if;

  select v.followup_status into v_atual
    from public.visitors v
   where v.id = p_id
     and v.created_at > now() - interval '30 days'
   for update;
  if not found then
    return json_build_object('ok', false, 'error', 'nao_encontrado');
  end if;

  if v_atual is null or v_atual = 'pending' then
    update public.visitors
       set followup_status = v_novo
     where id = p_id;
  end if;

  return json_build_object('ok', true);
end;
$$;


-- 5.7) Página /decisoes — visitantes cadastrados HOJE (horário de Manaus).
--      SÓ PARA A EQUIPE LOGADA (quem não está logado recebe erro).
--      Devolve só id, nome, "aceitou Jesus" e hora do cadastro.
--      Se p_church vier vazio, mostra de todas as igrejas (a equipe logada já
--      enxerga todos os visitantes no sistema).
create or replace function public.pub_decisions_today(p_church uuid default null)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz := date_trunc('day', now() at time zone 'America/Manaus') at time zone 'America/Manaus';
  v_lista  json;
begin
  if auth.uid() is null then
    raise exception 'Entre no sistema para ver as decisões.' using errcode = '42501';
  end if;

  select coalesce(
           json_agg(
             json_build_object(
               'id', v.id,
               'name', v.name,
               'accepted_jesus', coalesce(v.accepted_jesus, false),
               'created_at', v.created_at)
             order by v.created_at desc),
           '[]'::json)
    into v_lista
    from public.visitors v
   where v.created_at >= v_inicio
     and v.created_at <  v_inicio + interval '1 day'
     and (p_church is null or v.church_id = p_church);

  return v_lista;
end;
$$;


-- 5.8) Página /decisoes — marca/desmarca "aceitou Jesus".
--      SÓ PARA A EQUIPE LOGADA. Só vale para visitante cadastrado HOJE
--      (horário de Manaus).
create or replace function public.pub_decision_set(p_id uuid, p_value boolean)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz := date_trunc('day', now() at time zone 'America/Manaus') at time zone 'America/Manaus';
begin
  if auth.uid() is null then
    raise exception 'Entre no sistema para marcar as decisões.' using errcode = '42501';
  end if;

  update public.visitors v
     set accepted_jesus = coalesce(p_value, false)
   where v.id = p_id
     and v.created_at >= v_inicio
     and v.created_at <  v_inicio + interval '1 day';

  if not found then
    return json_build_object('ok', false, 'error', 'nao_encontrado');
  end if;
  return json_build_object('ok', true);
end;
$$;


-- 5.9) Página /cadastro-social/:id — dados públicos da campanha.
--      Só título, descrição, limite de vagas e QUANTOS cadastros já existem
--      (nunca os dados das pessoas).
create or replace function public.pub_social_campaign(p_campaign uuid)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_camp  public.social_campaigns%rowtype;
  v_total bigint;
begin
  select c.* into v_camp
    from public.social_campaigns c
   where c.id = p_campaign;
  if not found then
    return json_build_object('ok', false, 'error', 'nao_encontrada');
  end if;
  if v_camp.active is not true then
    return json_build_object('ok', false, 'error', 'encerrada');
  end if;

  select count(*) into v_total
    from public.social_registrations r
   where r.campaign_id = v_camp.id;

  return json_build_object(
    'ok', true,
    'id', v_camp.id,
    'title', v_camp.title,
    'description', v_camp.description,
    'max_capacity', v_camp.max_capacity,
    'active', v_camp.active,
    'count', v_total
  );
end;
$$;


-- 5.10) Página /cadastro-social/:id — grava o cadastro.
--       Tudo de uma vez só (a campanha fica "travada" durante a gravação,
--       então dois cadastros ao mesmo tempo não passam do limite de vagas).
--       Confere: campanha ativa, dados, limite por aparelho/rede, CPF
--       repetido na campanha, telefone usado demais na campanha, vagas.
--       Limite de vagas: igual à tela atual (cadastros >= max_capacity = esgotado;
--       max_capacity 0 = sem vagas).
--       Erros: 'encerrada', 'dados' (com 'campo'), 'limite', 'duplicado', 'esgotado'.
create or replace function public.pub_social_register(p_campaign uuid, p jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_camp      public.social_campaigns%rowtype;
  v_nome      text;
  v_doc       text;
  v_doc_dig   text;
  v_rg        text;
  v_fone      text;
  v_fone_dig  text;
  v_idade_txt text;
  v_idade     integer;
  v_fam_txt   text;
  v_familia   integer;
  v_soma      integer;
  v_dv        integer;
  v_total     bigint;
  v_ip        text;
begin
  -- Trava a campanha até o fim desta gravação
  select c.* into v_camp
    from public.social_campaigns c
   where c.id = p_campaign
   for update;
  if not found or v_camp.active is not true then
    return json_build_object('ok', false, 'error', 'encerrada');
  end if;

  if p is null or jsonb_typeof(p) <> 'object' then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'dados');
  end if;

  -- Nome completo: só letras (regra em pub_nome_ok), de 2 a 120 caracteres
  v_nome := btrim(regexp_replace(normalize(coalesce(p->>'full_name', ''), NFC), '\s+', ' ', 'g'));
  if not public.pub_nome_ok(v_nome) then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'full_name');
  end if;

  -- CPF: 11 números, não todos iguais, com os dígitos verificadores certos
  v_doc := btrim(coalesce(p->>'document_id', ''));
  v_doc_dig := regexp_replace(v_doc, '\D', '', 'g');
  if char_length(v_doc) > 20 or char_length(v_doc_dig) <> 11 or v_doc_dig ~ '^(\d)\1{10}$' then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'document_id');
  end if;
  v_soma := 0;
  for i in 1..9 loop
    v_soma := v_soma + substr(v_doc_dig, i, 1)::integer * (11 - i);
  end loop;
  v_dv := (v_soma * 10) % 11;
  if v_dv = 10 then v_dv := 0; end if;
  if v_dv <> substr(v_doc_dig, 10, 1)::integer then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'document_id');
  end if;
  v_soma := 0;
  for i in 1..10 loop
    v_soma := v_soma + substr(v_doc_dig, i, 1)::integer * (12 - i);
  end loop;
  v_dv := (v_soma * 10) % 11;
  if v_dv = 10 then v_dv := 0; end if;
  if v_dv <> substr(v_doc_dig, 11, 1)::integer then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'document_id');
  end if;

  -- RG (opcional): até 30 caracteres
  v_rg := nullif(btrim(coalesce(p->>'rg', '')), '');
  if v_rg is not null and (char_length(v_rg) > 30 or v_rg ~ '[[:cntrl:]]') then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'rg');
  end if;

  -- Telefone: de 10 a 13 números
  v_fone := btrim(coalesce(p->>'phone', ''));
  v_fone_dig := regexp_replace(v_fone, '\D', '', 'g');
  if char_length(v_fone) > 30 or char_length(v_fone_dig) < 10 or char_length(v_fone_dig) > 13 then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'phone');
  end if;

  -- Idade: de 18 a 120 (a tela pede no mínimo 18)
  v_idade_txt := btrim(coalesce(p->>'age', ''));
  if v_idade_txt !~ '^\d{1,3}$' then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'age');
  end if;
  v_idade := v_idade_txt::integer;
  if v_idade < 18 or v_idade > 120 then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'age');
  end if;

  -- Pessoas na família: de 1 a 50
  v_fam_txt := btrim(coalesce(p->>'family_size', ''));
  if v_fam_txt !~ '^\d{1,3}$' then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'family_size');
  end if;
  v_familia := v_fam_txt::integer;
  if v_familia < 1 or v_familia > 50 then
    return json_build_object('ok', false, 'error', 'dados', 'campo', 'family_size');
  end if;

  -- Proteção contra robôs: mesmo aparelho/rede (IP) nesta campanha, até 15
  -- tentativas a cada 10 minutos e 60 por dia. Conta ANTES da checagem de CPF
  -- repetido, para ninguém usar o formulário para descobrir quem se cadastrou.
  v_ip := public.pub_ip();
  if not public.pub_limite_ok('social_ip', v_ip || '|' || v_camp.id::text, 15, 60) then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- CPF repetido nesta campanha (compara só os números)
  if exists (
       select 1 from public.social_registrations r
        where r.campaign_id = v_camp.id
          and regexp_replace(r.document_id, '\D', '', 'g') = v_doc_dig
     ) then
    return json_build_object('ok', false, 'error', 'duplicado');
  end if;

  -- Mesmo telefone em mais de 3 cadastros desta campanha: recusa
  -- (uma família pode dividir o telefone, mas não dezenas de cadastros).
  if (select count(*) from public.social_registrations r
       where r.campaign_id = v_camp.id
         and regexp_replace(r.phone, '\D', '', 'g') = v_fone_dig) >= 3 then
    return json_build_object('ok', false, 'error', 'limite');
  end if;

  -- Vagas
  select count(*) into v_total
    from public.social_registrations r
   where r.campaign_id = v_camp.id;
  if v_total >= v_camp.max_capacity then
    return json_build_object('ok', false, 'error', 'esgotado');
  end if;

  insert into public.social_registrations (campaign_id, full_name, document_id, rg, phone, age, family_size)
  values (v_camp.id, v_nome, v_doc, v_rg, v_fone, v_idade, v_familia);

  return json_build_object('ok', true);
end;
$$;


-- 5.11) Quem pode usar as funções.
--       As páginas públicas (anon) e a equipe logada: cadastros, confirmação
--       e campanha social. Só a equipe logada: as decisões (/decisoes).
revoke all on function public.pub_departments(uuid)               from public;
revoke all on function public.pub_register_visitor(jsonb)         from public;
revoke all on function public.pub_register_volunteer(jsonb)       from public;
revoke all on function public.pub_register_coordinator(jsonb)     from public;
revoke all on function public.pub_visitor_confirmation(uuid)      from public;
revoke all on function public.pub_visitor_confirm(uuid, text)     from public;
revoke all on function public.pub_decisions_today(uuid)           from public, anon;
revoke all on function public.pub_decision_set(uuid, boolean)     from public, anon;
revoke all on function public.pub_social_campaign(uuid)           from public;
revoke all on function public.pub_social_register(uuid, jsonb)    from public;

grant execute on function public.pub_departments(uuid)            to anon, authenticated;
grant execute on function public.pub_register_visitor(jsonb)      to anon, authenticated;
grant execute on function public.pub_register_volunteer(jsonb)    to anon, authenticated;
grant execute on function public.pub_register_coordinator(jsonb)  to anon, authenticated;
grant execute on function public.pub_visitor_confirmation(uuid)   to anon, authenticated;
grant execute on function public.pub_visitor_confirm(uuid, text)  to anon, authenticated;
grant execute on function public.pub_decisions_today(uuid)        to authenticated;
grant execute on function public.pub_decision_set(uuid, boolean)  to authenticated;
grant execute on function public.pub_social_campaign(uuid)        to anon, authenticated;
grant execute on function public.pub_social_register(uuid, jsonb) to anon, authenticated;

commit;


-- ===========================================================================
-- PARTE B — fecha o acesso direto (rodar com o site novo já no ar)
-- ===========================================================================
begin;

-- ---------------------------------------------------------------------------
-- 6) Regras das tabelas para quem NÃO está logado (anon).
--    A equipe logada continua com as mesmas regras de antes.
-- ---------------------------------------------------------------------------

-- 6.1) Visitantes: sem login não lê, não cadastra direto e não altera.
--      (cadastro e confirmação agora passam pelas funções acima)
drop policy if exists "Allow anon insert to visitors" on public.visitors;
drop policy if exists "Allow anon select on visitors" on public.visitors;
drop policy if exists "Permitir atualização de feedback por visitantes" on public.visitors;
revoke update (followup_status, accepted_jesus) on public.visitors from anon;
revoke all on table public.visitors from anon;

-- 6.2) Voluntários: sem login não lê e não cadastra direto.
drop policy if exists "Allow anon insert to volunteers" on public.volunteers;
drop policy if exists "anon ve so o cadastro que acabou de fazer" on public.volunteers;
revoke all on table public.volunteers from anon;

-- 6.3) Coordenadores: sem login não lê e não cadastra direto.
drop policy if exists "Allow anon insert to coordenadores" on public.coordenadores;
drop policy if exists "Allow anon select on coordenadores" on public.coordenadores;
revoke all on table public.coordenadores from anon;

-- 6.4) Cadastros sociais (cestas): sem login não cadastra direto
--      (a regra da equipe logada continua a mesma).
drop policy if exists "Permitir inserção pública" on public.social_registrations;
revoke all on table public.social_registrations from anon;

-- 6.5) Membros: nenhuma página pública cadastra membro; só a equipe logada.
drop policy if exists "Allow public insert to members" on public.members;
revoke all on table public.members from anon;

-- 6.6) Envios em massa: a regra valia para qualquer pessoa; agora só logado.
drop policy if exists "Authenticated users can manage bulk_send_jobs" on public.bulk_send_jobs;
drop policy if exists "logado gerencia envios em massa" on public.bulk_send_jobs;
create policy "logado gerencia envios em massa" on public.bulk_send_jobs
  for all to authenticated
  using (true) with check (true);
revoke all on table public.bulk_send_jobs from anon;

-- Continuam como estão (sem dado pessoal): leitura pública de igrejas,
-- de feedback_config e de campanhas sociais ativas; envio público de
-- pesquisas (feedbacks). church_settings não é alterado aqui.

commit;

-- ---------------------------------------------------------------------------
-- DESFAZER (volta as regras ao que eram antes desta fase 2).
-- Os privilégios abaixo supõem o padrão do Supabase (anon com "all" nas
-- tabelas). Se a consulta do topo mostrou algo diferente, ajuste.
--
-- begin;
-- -- visitantes
-- grant all on table public.visitors to anon;
-- revoke update on public.visitors from anon;
-- grant update (followup_status, accepted_jesus) on public.visitors to anon;
-- create policy "Allow anon insert to visitors" on public.visitors for insert to anon with check (true);
-- create policy "Allow anon select on visitors" on public.visitors for select to anon using (true);
-- create policy "Permitir atualização de feedback por visitantes" on public.visitors for update to anon using (true) with check (true);
--
-- -- voluntários
-- grant all on table public.volunteers to anon;
-- create policy "Allow anon insert to volunteers" on public.volunteers for insert to anon with check (true);
-- create policy "anon ve so o cadastro que acabou de fazer" on public.volunteers for select to anon using (created_at > now() - interval '10 minutes');
--
-- -- coordenadores
-- grant all on table public.coordenadores to anon;
-- create policy "Allow anon insert to coordenadores" on public.coordenadores for insert to anon with check (true);
-- create policy "Allow anon select on coordenadores" on public.coordenadores for select to anon using (true);
--
-- -- cadastros sociais
-- grant all on table public.social_registrations to anon;
-- create policy "Permitir inserção pública" on public.social_registrations for insert to public with check (true);
--
-- -- membros
-- grant all on table public.members to anon;
-- create policy "Allow public insert to members" on public.members for insert to public with check (true);
--
-- -- envios em massa
-- grant all on table public.bulk_send_jobs to anon;
-- drop policy if exists "logado gerencia envios em massa" on public.bulk_send_jobs;
-- create policy "Authenticated users can manage bulk_send_jobs" on public.bulk_send_jobs for all to public using (true) with check (true);
-- commit;
--
-- Só se voltar também o código antigo do site (as páginas públicas usam
-- estas funções), apague o gatilho, as funções e a tabela de tentativas:
--
-- begin;
-- drop trigger if exists visitors_escolhe_coordenador on public.visitors;
-- drop function if exists public.visitors_escolhe_coordenador();
-- drop function if exists public.pub_departments(uuid);
-- drop function if exists public.pub_register_visitor(jsonb);
-- drop function if exists public.pub_register_volunteer(jsonb);
-- drop function if exists public.pub_register_coordinator(jsonb);
-- drop function if exists public.pub_visitor_confirmation(uuid);
-- drop function if exists public.pub_visitor_confirm(uuid, text);
-- drop function if exists public.pub_decisions_today(uuid);
-- drop function if exists public.pub_decision_set(uuid, boolean);
-- drop function if exists public.pub_social_campaign(uuid);
-- drop function if exists public.pub_social_register(uuid, jsonb);
-- drop function if exists public.pub_limite_ok(text, text, integer, integer);
-- drop function if exists public.pub_ip();
-- drop function if exists public.pub_nome_ok(text);
-- drop function if exists public.pub_bairro_ok(text);
-- drop table if exists public.pub_tentativas;
-- -- as colunas novas podem ficar (não atrapalham); se quiser tirar:
-- -- alter table public.visitors drop column if exists admin_alert_sent;
-- -- alter table public.coordenadores drop column if exists aprovado;
-- commit;
