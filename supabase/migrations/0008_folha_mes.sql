-- SE Gestão · etapa 8 do banco de dados
-- Cria: folha_mes (custo real de cada funcionário no mês, lido do holerite ou digitado),
--       folha_guias (guias de FGTS e INSS do mês) e a pasta fechada "folha" para guardar os PDFs.
-- Holerite tem CPF e salário (LGPD): só o DONO e o GERENTE da loja veem e alteram.
-- Precisa da etapa 7 (função sou_gestor). Pode rodar mais de uma vez sem problema.

create table if not exists public.folha_mes (
  loja_id           uuid not null references public.lojas(id) on delete cascade,
  mes               date not null,               -- sempre o dia 1 do mês
  nome              text not null,
  salario           numeric(12,2) not null default 0,
  horas_extras      numeric(12,2) not null default 0, -- horas extras + DSR
  domingos          numeric(12,2) not null default 0, -- VR de domingos
  beneficio         numeric(12,2) not null default 0, -- cesta básica
  outros_proventos  numeric(12,2) not null default 0,
  inss              numeric(12,2) not null default 0, -- desconto do funcionário
  irrf              numeric(12,2) not null default 0,
  outros_descontos  numeric(12,2) not null default 0, -- faltas, adiantamento, vale...
  liquido           numeric(12,2) not null default 0,
  fgts              numeric(12,2) not null default 0, -- pago pela loja
  origem            text not null default 'manual' check (origem in ('holerite', 'manual')),
  arquivo           text,
  atualizado_em     timestamptz not null default now(),
  primary key (loja_id, mes, nome)
);

create table if not exists public.folha_guias (
  loja_id        uuid not null references public.lojas(id) on delete cascade,
  mes            date not null,
  tipo           text not null check (tipo in ('fgts', 'inss')),
  valor          numeric(12,2) not null default 0,
  arquivo        text,
  atualizado_em  timestamptz not null default now(),
  primary key (loja_id, mes, tipo)
);

drop trigger if exists folha_mes_atualizado_em on public.folha_mes;
create trigger folha_mes_atualizado_em before update on public.folha_mes
  for each row execute function public.marcar_atualizacao();
drop trigger if exists folha_guias_atualizado_em on public.folha_guias;
create trigger folha_guias_atualizado_em before update on public.folha_guias
  for each row execute function public.marcar_atualizacao();

alter table public.folha_mes enable row level security;
alter table public.folha_guias enable row level security;

drop policy if exists "gestor vê a folha" on public.folha_mes;
drop policy if exists "gestor grava a folha" on public.folha_mes;
drop policy if exists "gestor altera a folha" on public.folha_mes;
drop policy if exists "gestor apaga a folha" on public.folha_mes;
create policy "gestor vê a folha" on public.folha_mes for select to authenticated using (public.sou_gestor(loja_id));
create policy "gestor grava a folha" on public.folha_mes for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera a folha" on public.folha_mes for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga a folha" on public.folha_mes for delete to authenticated using (public.sou_gestor(loja_id));

drop policy if exists "gestor vê as guias" on public.folha_guias;
drop policy if exists "gestor grava as guias" on public.folha_guias;
drop policy if exists "gestor altera as guias" on public.folha_guias;
drop policy if exists "gestor apaga as guias" on public.folha_guias;
create policy "gestor vê as guias" on public.folha_guias for select to authenticated using (public.sou_gestor(loja_id));
create policy "gestor grava as guias" on public.folha_guias for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera as guias" on public.folha_guias for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga as guias" on public.folha_guias for delete to authenticated using (public.sou_gestor(loja_id));

revoke all on public.folha_mes, public.folha_guias from anon;
grant select, insert, update, delete on public.folha_mes, public.folha_guias to authenticated;

-- Pasta fechada para os PDFs (holerites e guias). Cada arquivo fica em <loja_id>/<mês>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('folha', 'folha', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

create or replace function public.loja_da_pasta(p_nome text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when split_part(p_nome, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_nome, '/', 1)::uuid end;
$$;

drop policy if exists "gestor vê os pdfs da folha" on storage.objects;
drop policy if exists "gestor envia pdfs da folha" on storage.objects;
drop policy if exists "gestor apaga pdfs da folha" on storage.objects;
create policy "gestor vê os pdfs da folha" on storage.objects for select to authenticated
  using (bucket_id = 'folha' and public.sou_gestor(public.loja_da_pasta(name)));
create policy "gestor envia pdfs da folha" on storage.objects for insert to authenticated
  with check (bucket_id = 'folha' and public.sou_gestor(public.loja_da_pasta(name)));
create policy "gestor apaga pdfs da folha" on storage.objects for delete to authenticated
  using (bucket_id = 'folha' and public.sou_gestor(public.loja_da_pasta(name)));
