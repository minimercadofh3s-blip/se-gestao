-- SE Gestão · etapa 22 do banco de dados: depósito do dinheiro da loja no banco.
-- Cria: depositos (um registro por depósito: data e valor). O valor sai do Dinheiro da loja e entra na Conta da empresa.
-- Pode rodar mais de uma vez sem problema.

create table if not exists public.depositos (
  id         uuid primary key default gen_random_uuid(),
  loja_id    uuid not null references public.lojas(id) on delete cascade,
  data       date not null,
  valor      numeric(12, 2) not null check (valor > 0),
  criado_por uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em  timestamptz not null default now()
);
create index if not exists depositos_loja_data on public.depositos (loja_id, data);

alter table public.depositos enable row level security;
drop policy if exists "membro vê os depósitos" on public.depositos;
drop policy if exists "membro lança depósito" on public.depositos;
drop policy if exists "membro apaga depósito" on public.depositos;
create policy "membro vê os depósitos" on public.depositos for select to authenticated using (public.sou_membro(loja_id));
create policy "membro lança depósito" on public.depositos for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro apaga depósito" on public.depositos for delete to authenticated using (public.sou_membro(loja_id));
revoke all on public.depositos from anon;
grant select, insert, delete on public.depositos to authenticated;
