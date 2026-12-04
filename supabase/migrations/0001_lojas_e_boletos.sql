-- SE Gestão · etapa 1 do banco de dados
-- Cria: lojas, quem tem acesso a cada loja (membros_loja) e boletos (contas a pagar).
-- Regra principal: cada usuário só enxerga e altera dados das lojas de que é membro
-- (Row Level Security). Assim o sistema pode ter vários mercados sem misturar dados.

-- 1. Lojas ------------------------------------------------------------------
create table public.lojas (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null,
  razao_social  text,
  cnpj          text unique,
  criado_em     timestamptz not null default now()
);

-- 2. Quem tem acesso a cada loja -----------------------------------------------
create table public.membros_loja (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  usuario_id  uuid not null references auth.users(id) on delete cascade,
  papel       text not null default 'operador' check (papel in ('dono', 'gerente', 'operador')),
  criado_em   timestamptz not null default now(),
  primary key (loja_id, usuario_id)
);
create index membros_loja_usuario_idx on public.membros_loja (usuario_id);

-- Diz se o usuário logado é membro da loja. Usada pelas regras de acesso.
create function public.sou_membro(p_loja uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membros_loja m
    where m.loja_id = p_loja and m.usuario_id = (select auth.uid())
  );
$$;

-- 3. Boletos (contas a pagar) ----------------------------------------------------
-- A data em que o boleto é pago de fato (próximo dia útil quando vence em fim de
-- semana ou feriado) é calculada pelo sistema a partir do vencimento.
create table public.boletos (
  id            uuid primary key default gen_random_uuid(),
  loja_id       uuid not null references public.lojas(id) on delete cascade,
  vencimento    date not null,
  fornecedor    text not null,
  documento     text,
  valor         numeric(12, 2) not null check (valor > 0),
  forma         text not null default 'Boleto' check (forma in ('Boleto', 'Pix', 'Sangria', 'Dinheiro')),
  pago          boolean not null default false,
  pago_em       date,
  observacao    text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index boletos_loja_vencimento_idx on public.boletos (loja_id, vencimento);

create function public.marcar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger boletos_atualizado_em before update on public.boletos
  for each row execute function public.marcar_atualizacao();

-- 4. Regras de acesso (Row Level Security) -------------------------------------
alter table public.lojas        enable row level security;
alter table public.membros_loja enable row level security;
alter table public.boletos      enable row level security;

create policy "membro vê a loja" on public.lojas
  for select to authenticated using (public.sou_membro(id));

create policy "usuário vê os próprios acessos" on public.membros_loja
  for select to authenticated using (usuario_id = (select auth.uid()));

create policy "membro vê os boletos da loja" on public.boletos
  for select to authenticated using (public.sou_membro(loja_id));
create policy "membro lança boletos na loja" on public.boletos
  for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro altera boletos da loja" on public.boletos
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
create policy "membro apaga boletos da loja" on public.boletos
  for delete to authenticated using (public.sou_membro(loja_id));

-- Quem não fez login não acessa nada. Usuários logados passam pelas regras acima.
revoke all on public.lojas, public.membros_loja, public.boletos from anon;
grant select on public.lojas, public.membros_loja to authenticated;
grant select, insert, update, delete on public.boletos to authenticated;
revoke execute on function public.sou_membro(uuid) from public, anon;
grant execute on function public.sou_membro(uuid) to authenticated;

-- 5. Primeira loja -------------------------------------------------------------------
insert into public.lojas (nome, razao_social, cnpj)
values ('Mercado Esperança · Loja 2', 'Minimercado FH', '52.557.495/0001-58');
