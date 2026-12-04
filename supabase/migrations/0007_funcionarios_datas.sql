-- SE Gestão · etapa 7 do banco de dados
-- Cria: funcionarios_datas (data de admissão e férias já tiradas de cada funcionário).
-- São dados pessoais (LGPD): só o DONO e o GERENTE da loja veem e alteram.
-- Pode rodar mais de uma vez sem problema.

create or replace function public.sou_gestor(p_loja uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membros_loja m
    where m.loja_id = p_loja and m.usuario_id = (select auth.uid()) and m.papel in ('dono', 'gerente')
  );
$$;
revoke execute on function public.sou_gestor(uuid) from public, anon;
grant execute on function public.sou_gestor(uuid) to authenticated;

create table if not exists public.funcionarios_datas (
  loja_id        uuid not null references public.lojas(id) on delete cascade,
  nome           text not null,
  admissao       date,
  ferias_tiradas integer not null default 0 check (ferias_tiradas between 0 and 50),
  atualizado_em  timestamptz not null default now(),
  primary key (loja_id, nome)
);

drop trigger if exists funcionarios_datas_atualizado_em on public.funcionarios_datas;
create trigger funcionarios_datas_atualizado_em before update on public.funcionarios_datas
  for each row execute function public.marcar_atualizacao();

alter table public.funcionarios_datas enable row level security;

drop policy if exists "gestor vê as datas" on public.funcionarios_datas;
drop policy if exists "gestor grava as datas" on public.funcionarios_datas;
drop policy if exists "gestor altera as datas" on public.funcionarios_datas;
drop policy if exists "gestor apaga as datas" on public.funcionarios_datas;
create policy "gestor vê as datas" on public.funcionarios_datas
  for select to authenticated using (public.sou_gestor(loja_id));
create policy "gestor grava as datas" on public.funcionarios_datas
  for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera as datas" on public.funcionarios_datas
  for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga as datas" on public.funcionarios_datas
  for delete to authenticated using (public.sou_gestor(loja_id));

revoke all on public.funcionarios_datas from anon;
grant select, insert, update, delete on public.funcionarios_datas to authenticated;
