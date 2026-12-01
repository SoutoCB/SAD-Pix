-- SAD de Recebimentos via WhatsApp: tabelas para o Supabase (PostgreSQL)
-- Cole no SQL Editor do Supabase e execute de uma vez.
-- Tabelas: cliente, pagamento, ahp_julgamento (iguais ao documento de modelagem).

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

-- 3. Julgamentos do AHP (um registro por usuário e par de critérios)
--    valor = quanto criterio_a é mais importante que criterio_b (escala de Saaty, de 1/9 a 9).
--    Cada par é guardado em uma só direção: criterio_a vem antes de criterio_b em ordem alfabética
--    (dias_sem_pagar < frequencia < ticket_medio < valor_total). O inverso é 1/valor.
create table public.ahp_julgamento (
  id          bigint generated always as identity primary key,
  usuario_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  criterio_a  text not null check (criterio_a in ('valor_total', 'frequencia', 'ticket_medio', 'dias_sem_pagar')),
  criterio_b  text not null check (criterio_b in ('valor_total', 'frequencia', 'ticket_medio', 'dias_sem_pagar')),
  valor       numeric(8,4) not null check (valor >= 0.1111 and valor <= 9),
  check (criterio_a < criterio_b),
  unique (usuario_id, criterio_a, criterio_b)
);

-- 4. Segurança por linha (RLS): o acesso é só depois de fazer login.
alter table public.cliente        enable row level security;
alter table public.pagamento      enable row level security;
alter table public.ahp_julgamento enable row level security;

-- usuário logado lê e grava clientes e pagamentos
create policy "acesso autenticado" on public.cliente
  for all to authenticated using (true) with check (true);
create policy "acesso autenticado" on public.pagamento
  for all to authenticated using (true) with check (true);

-- cada usuário só vê e altera os próprios julgamentos AHP
create policy "somente o dono" on public.ahp_julgamento
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
