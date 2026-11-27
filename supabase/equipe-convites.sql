-- =========================================================
-- Administradores do sistema: convite por e-mail
-- A função 'equipe' (servidor) cria a conta já aprovada e chama esta função para mandar
-- o e-mail de convite pelo Resend (chave no cofre 'resend_api_key').
-- O link abre o login do sistema com o e-mail preenchido; a pessoa entra com o código de 6 números.
-- Só o servidor (service_role) pode chamar.
-- =========================================================
create or replace function public.equipe_email_convite(p_email text, p_nome text, p_por text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key   text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nome  text := btrim(coalesce(p_nome, ''));
  v_por   text := btrim(coalesce(p_por, ''));
  v_link  text;
  v_esc   text;
  v_body  text;
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return false;
  end if;
  select s.decrypted_secret into v_key from vault.decrypted_secrets s where s.name = 'resend_api_key' limit 1;
  if v_key is null then
    return false;
  end if;

  v_link := 'https://sistema.chamachurch.com.br/login?convite=1&email='
            || replace(replace(replace(v_email, '%', '%25'), '+', '%2B'), '@', '%40');
  -- nome seguro para o HTML
  v_esc := replace(replace(replace(replace(v_nome, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');

  v_body := '<div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">'
    || '<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:36px 32px;color:#111111;">'
    || '<img src="https://chamachurch.com.br/assets/img/logo-preto.png" alt="Chama Church" height="44" style="display:block;height:44px;width:auto;margin:0 auto 24px;border:0;">'
    || '<p style="font-size:16px;line-height:24px;margin:0 0 12px;">' || case when v_esc = '' then 'Olá!' else 'Olá, ' || v_esc || '!' end || '</p>'
    || '<p style="font-size:16px;line-height:24px;margin:0 0 12px;">Você foi convidado(a) para ser administrador(a) do <strong>sistema de gestão da Chama Church</strong>'
    || case when v_por = '' then '' else ' por ' || replace(replace(v_por, '<', '&lt;'), '>', '&gt;') end || '.</p>'
    || '<p style="font-size:16px;line-height:24px;margin:0;">O seu acesso já está liberado. Toque no botão, confirme o seu e-mail e digite o código de 6 números que vamos te enviar.</p>'
    || '<p style="margin:28px 0 8px;text-align:center;"><a href="' || v_link || '" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:999px;">Entrar no sistema</a></p>'
    || '<p style="font-size:13px;line-height:20px;color:#555555;margin:16px 0 0;">Se o botão não abrir, copie este endereço no navegador:<br>' || v_link || '</p>'
    || '<p style="font-size:13px;line-height:20px;color:#555555;margin:12px 0 0;">Não esperava este convite? É só ignorar este e-mail.</p>'
    || '</div><p style="text-align:center;font-size:12px;line-height:18px;color:#888888;margin:16px 0 0;">Chama Church · Manaus/AM</p></div>';

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object(
      'from', 'Chama Church <nao-responda@chamachurch.com.br>',
      'to', jsonb_build_array(v_email),
      'subject', 'Convite: sistema de gestão da Chama Church',
      'html', v_body,
      'text', (case when v_nome = '' then 'Olá!' else 'Olá, ' || v_nome || '!' end)
              || E'\n\nVocê foi convidado(a) para ser administrador(a) do sistema de gestão da Chama Church.'
              || E'\nO seu acesso já está liberado. Abra o link, confirme o seu e-mail e digite o código de 6 números que vamos te enviar:\n\n'
              || v_link || E'\n\nNão esperava este convite? É só ignorar este e-mail.\n\nChama Church · Manaus/AM'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    timeout_milliseconds := 10000
  );
  return true;
end;
$$;

revoke all on function public.equipe_email_convite(text, text, text) from public, anon, authenticated;
grant execute on function public.equipe_email_convite(text, text, text) to service_role;
