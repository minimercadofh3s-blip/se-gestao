-- SE Gestão · etapa 21 do banco de dados: antecipação do crédito (Cielo).
-- Cria: antecipacoes (um registro por antecipação: data, valor bruto antecipado, taxa e quanto caiu no Itaú).
-- O líquido entra na conta da empresa no dia; o crédito antecipado deixa de ser esperado nos dias seguintes;
-- a taxa vira um lançamento pago em Boletos (Financeiro › Taxas de cartão), que vai para a DRE.
-- Pode rodar mais de uma vez sem problema.

create table if not exists public.antecipacoes (
  id         uuid primary key default gen_random_uuid(),
  loja_id    uuid not null references public.lojas(id) on delete cascade,
  data       date not null,
  bruto      numeric(12, 2) not null check (bruto > 0),
  liquido    numeric(12, 2) not null check (liquido > 0),
  taxa_pct   numeric(7, 4),
  boleto_taxa uuid references public.boletos(id) on delete set null,
  criado_por uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em  timestamptz not null default now()
);
create index if not exists antecipacoes_loja_data on public.antecipacoes (loja_id, data);

alter table public.antecipacoes enable row level security;
drop policy if exists "membro vê as antecipações" on public.antecipacoes;
drop policy if exists "gestor lança antecipação" on public.antecipacoes;
drop policy if exists "gestor apaga antecipação" on public.antecipacoes;
create policy "membro vê as antecipações" on public.antecipacoes for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor lança antecipação" on public.antecipacoes for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor apaga antecipação" on public.antecipacoes for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.antecipacoes from anon;
grant select, insert, delete on public.antecipacoes to authenticated;
