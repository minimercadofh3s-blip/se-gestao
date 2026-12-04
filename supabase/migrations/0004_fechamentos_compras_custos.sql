-- SE Gestão · etapa 4 do banco de dados
-- Acrescenta ao fechamento do dia as colunas da planilha Fluxo de Caixa:
-- compras realizadas, custo fixo e conta variável (lançados à mão até o módulo Compras ficar pronto).
alter table public.fechamentos
  add column if not exists compras        numeric(12, 2) not null default 0 check (compras >= 0),
  add column if not exists custo_fixo     numeric(12, 2) not null default 0 check (custo_fixo >= 0),
  add column if not exists conta_variavel numeric(12, 2) not null default 0 check (conta_variavel >= 0);

-- Venda total de meses que não têm o fechamento dia a dia (ex.: setembro/2026).
-- Usada só para a "venda prevista do mês" (média dos 3 meses anteriores).
create table if not exists public.vendas_mes (
  loja_id    uuid not null references public.lojas(id) on delete cascade,
  mes        date not null check (extract(day from mes) = 1),
  venda      numeric(12, 2) not null check (venda >= 0),
  criado_em  timestamptz not null default now(),
  primary key (loja_id, mes)
);
alter table public.vendas_mes enable row level security;
drop policy if exists "membro vê as vendas do mês" on public.vendas_mes;
create policy "membro vê as vendas do mês" on public.vendas_mes
  for select to authenticated using (public.sou_membro(loja_id));
drop policy if exists "membro lança as vendas do mês" on public.vendas_mes;
create policy "membro lança as vendas do mês" on public.vendas_mes
  for insert to authenticated with check (public.sou_membro(loja_id));
drop policy if exists "membro corrige as vendas do mês" on public.vendas_mes;
create policy "membro corrige as vendas do mês" on public.vendas_mes
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
revoke all on public.vendas_mes from anon;
grant select, insert, update on public.vendas_mes to authenticated;
