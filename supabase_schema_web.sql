-- SAD de Recebimentos via WhatsApp: tabelas para o Supabase (PostgreSQL)
-- Cole no SQL Editor do Supabase e execute de uma vez.
-- Tabelas: cliente e pagamento.

-- ---------------------------------------------------------------
-- (Opcional) Se você já rodou os scripts anteriores, descomente
-- as linhas abaixo ANTES de executar, para apagar as tabelas antigas.
-- ATENÇÃO: isso apaga os dados dessas tabelas.
-- ---------------------------------------------------------------
-- drop table if exists public.contato_reativacao cascade;
-- drop table if exists public.parametro cascade;
-- drop table if exists public.pagamento cascade;
-- drop table if exists public.importacao cascade;
-- drop table if exists public.cliente cascade;

-- 1. Clientes do restaurante (aparecem só como dados; não usam o sistema)
create table public.cliente (
  id         bigint generated always as identity primary key,
  nome       varchar(120) not null,
  telefone   varchar(20) unique,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

-- nome único, sem diferenciar maiúsculas de minúsculas
create unique index uq_cliente_nome on public.cliente (lower(nome));

-- cliente genérico para pagamentos sem nome identificável ("-" e "Cliente" nas planilhas)
insert into public.cliente (nome) values ('Não identificado');

-- 2. Pagamentos recebidos (todos por Pix)
create table public.pagamento (
  id              bigint generated always as identity primary key,
  cliente_id      bigint not null references public.cliente(id),
  data_pagamento  date not null,
  valor           numeric(10,2) not null check (valor > 0)
);

create index idx_pagamento_cliente_data on public.pagamento (cliente_id, data_pagamento);
create index idx_pagamento_data         on public.pagamento (data_pagamento);

-- 3. Segurança por linha (RLS): o acesso é só depois de fazer login.
alter table public.cliente        enable row level security;
alter table public.pagamento      enable row level security;

-- usuário logado lê e grava clientes e pagamentos
create policy "acesso autenticado" on public.cliente
  for all to authenticated using (true) with check (true);
create policy "acesso autenticado" on public.pagamento
  for all to authenticated using (true) with check (true);
