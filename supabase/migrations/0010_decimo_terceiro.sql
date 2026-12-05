-- SE Gestão · etapa 10 do banco de dados
-- Cria: decimo_terceiro (o que já foi pago de 13º a cada funcionário, por ano).
-- Dado pessoal (LGPD): só o DONO e o GERENTE da loja veem e alteram. Precisa da etapa 7 (sou_gestor).
-- Pode rodar mais de uma vez sem problema.

create table if not exists public.decimo_terceiro (
  loja_id          uuid not null references public.lojas(id) on delete cascade,
  ano              integer not null check (ano between 2020 and 2100),
  nome             text not null,
  primeira         numeric(12,2) not null default 0,   -- 1ª parcela paga (R$)
  primeira_paga_em date,
  segunda_paga_em  date,
  atualizado_em    timestamptz not null default now(),
  primary key (loja_id, ano, nome)
);

drop trigger if exists decimo_terceiro_atualizado_em on public.decimo_terceiro;
create trigger decimo_terceiro_atualizado_em before update on public.decimo_terceiro
  for each row execute function public.marcar_atualizacao();

alter table public.decimo_terceiro enable row level security;
drop policy if exists "gestor vê o 13" on public.decimo_terceiro;
drop policy if exists "gestor grava o 13" on public.decimo_terceiro;
drop policy if exists "gestor altera o 13" on public.decimo_terceiro;
drop policy if exists "gestor apaga o 13" on public.decimo_terceiro;
create policy "gestor vê o 13" on public.decimo_terceiro for select to authenticated using (public.sou_gestor(loja_id));
create policy "gestor grava o 13" on public.decimo_terceiro for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera o 13" on public.decimo_terceiro for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga o 13" on public.decimo_terceiro for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.decimo_terceiro from anon;
grant select, insert, update, delete on public.decimo_terceiro to authenticated;
