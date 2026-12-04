-- SE Gestão · etapa 2 do banco de dados
-- Cria: saldos_banco (o saldo da conta da loja, informado pelo dono, um por dia).
-- O Painel usa o saldo mais recente para avisar quando os pagamentos do dia passam do saldo.

create table public.saldos_banco (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  data        date not null,
  saldo       numeric(12, 2) not null,
  criado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (loja_id, data)
);

create trigger saldos_banco_atualizado_em before update on public.saldos_banco
  for each row execute function public.marcar_atualizacao();

alter table public.saldos_banco enable row level security;

create policy "membro vê o saldo da loja" on public.saldos_banco
  for select to authenticated using (public.sou_membro(loja_id));
create policy "membro informa o saldo da loja" on public.saldos_banco
  for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro corrige o saldo da loja" on public.saldos_banco
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
create policy "membro apaga o saldo da loja" on public.saldos_banco
  for delete to authenticated using (public.sou_membro(loja_id));

revoke all on public.saldos_banco from anon;
grant select, insert, update, delete on public.saldos_banco to authenticated;
