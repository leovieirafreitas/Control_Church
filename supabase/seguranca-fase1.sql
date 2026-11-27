-- Segurança, fase 1 (27/11/2026)
-- Fecha o que estava aberto para quem NÃO está logado e que o sistema não usa.
-- Não muda nada para quem usa o sistema nem para os formulários públicos.
-- Para desfazer: ver o bloco "DESFAZER" no fim do arquivo.

begin;

-- 1) Voluntários (tem CPF, e-mail, nascimento).
--    Antes: qualquer pessoa lia a lista inteira.
--    Agora: sem login só dá para ver o cadastro que acabou de ser feito
--    (o formulário público precisa receber de volta a linha que gravou).
drop policy "Allow anon select on volunteers" on public.volunteers;
create policy "anon ve so o cadastro que acabou de fazer" on public.volunteers
  for select to anon
  using (created_at > now() - interval '10 minutes');

-- 2) Modelos de mensagem.
--    Antes: qualquer pessoa lia, criava, alterava e apagava.
--    Agora: só quem está logado.
drop policy "Enable delete access for all users" on public.message_templates;
drop policy "Enable insert access for all users" on public.message_templates;
drop policy "Enable read access for all users" on public.message_templates;
drop policy "Enable update access for all users" on public.message_templates;
create policy "logado gerencia modelos de mensagem" on public.message_templates
  for all to authenticated
  using (true) with check (true);

-- 3) Visitantes.
--    Antes: sem login dava para alterar QUALQUER campo de qualquer visitante.
--    Agora: sem login só as duas colunas que as páginas públicas usam
--    (/confirmar -> followup_status, /decisoes -> accepted_jesus).
revoke update on public.visitors from anon;
grant update (followup_status, accepted_jesus) on public.visitors to anon;

-- 4) Arquivos do Supabase (bucket church-assets, vazio; o sistema usa o R2).
--    Antes: qualquer pessoa enviava e alterava arquivos.
--    Agora: só quem está logado. A leitura continua pública.
drop policy "Upload Público para Todos" on storage.objects;
drop policy "Atualização Pública" on storage.objects;
create policy "logado envia em church-assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'church-assets');
create policy "logado altera em church-assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'church-assets');

commit;

-- ---------------------------------------------------------------------------
-- DESFAZER (volta ao que era antes):
--
-- begin;
-- drop policy "anon ve so o cadastro que acabou de fazer" on public.volunteers;
-- create policy "Allow anon select on volunteers" on public.volunteers for select to anon using (true);
--
-- drop policy "logado gerencia modelos de mensagem" on public.message_templates;
-- create policy "Enable delete access for all users" on public.message_templates for delete to public using (true);
-- create policy "Enable insert access for all users" on public.message_templates for insert to public with check (true);
-- create policy "Enable read access for all users" on public.message_templates for select to public using (true);
-- create policy "Enable update access for all users" on public.message_templates for update to public using (true) with check (true);
--
-- grant update on public.visitors to anon;
--
-- drop policy "logado envia em church-assets" on storage.objects;
-- drop policy "logado altera em church-assets" on storage.objects;
-- create policy "Upload Público para Todos" on storage.objects for insert to public with check (bucket_id = 'church-assets');
-- create policy "Atualização Pública" on storage.objects for update to public using (bucket_id = 'church-assets');
-- commit;
