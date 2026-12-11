-- Calculadora de lucro: receitas de outras fontes e custos informados pelo dono.
-- Rode UMA vez no SQL Editor do Supabase (pode rodar antes ou depois do supabase_permissoes.sql).
-- O Pix não é guardado aqui: ele vem da tabela pagamento.

create table if not exists public.lancamento (
  id         bigint generated always as identity primary key,
  mes        date not null check (extract(day from mes) = 1),   -- sempre o dia 1 do mês
  tipo       text not null check (tipo in ('receita', 'custo')),
  descricao  varchar(80) not null,
  valor      numeric(12,2) not null check (valor > 0),
  criado_em  timestamptz not null default now()
);

create index if not exists idx_lancamento_mes on public.lancamento (mes);

alter table public.lancamento enable row level security;

drop policy if exists "leitura" on public.lancamento;
drop policy if exists "escrita" on public.lancamento;

-- todo usuário logado lê; só quem não é "leitor" grava
create policy "leitura" on public.lancamento for select to authenticated using (true);
create policy "escrita" on public.lancamento for all to authenticated
  using      (coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') <> 'leitor')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') <> 'leitor');
