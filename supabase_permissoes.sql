-- Conta de consulta (ex.: a da professora): só lê, não registra, edita nem exclui.
-- Rode DEPOIS de supabase_schema_web.sql. É opcional: sem isso, toda conta logada pode editar.
--
-- 1) Troque o e-mail abaixo pelo da conta que deve ser SÓ DE CONSULTA e execute tudo.
--    (O e-mail fica só aqui no SQL Editor do Supabase; não coloque no repositório.)
-- 2) Depois de rodar, a pessoa precisa sair e entrar de novo para valer.

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"papel": "leitor"}'::jsonb
where email = 'TROQUE-PELO-EMAIL-DA-CONTA-DE-CONSULTA';

-- Leitura continua liberada para quem está logado; escrita só para quem não é "leitor".
drop policy if exists "acesso autenticado" on public.cliente;
drop policy if exists "acesso autenticado" on public.pagamento;

create policy "leitura" on public.cliente   for select to authenticated using (true);
create policy "leitura" on public.pagamento for select to authenticated using (true);

create policy "escrita" on public.cliente for all to authenticated
  using      (coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') <> 'leitor')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') <> 'leitor');
create policy "escrita" on public.pagamento for all to authenticated
  using      (coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') <> 'leitor')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') <> 'leitor');
