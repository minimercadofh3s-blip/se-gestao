-- SE Gestão · etapa 3 do banco de dados
-- Cria: fechamentos (o fechamento de caixa de cada dia, como na planilha Fluxo de Caixa).
-- Total conferido = dinheiro + débito + crédito + alimentação + convênio + Pix.
-- Diferença de caixa = total conferido − venda do sistema + sangria.

create table public.fechamentos (
  id             uuid primary key default gen_random_uuid(),
  loja_id        uuid not null references public.lojas(id) on delete cascade,
  data           date not null,
  dinheiro       numeric(12, 2) not null default 0 check (dinheiro >= 0),
  debito         numeric(12, 2) not null default 0 check (debito >= 0),
  credito        numeric(12, 2) not null default 0 check (credito >= 0),
  alimentacao    numeric(12, 2) not null default 0 check (alimentacao >= 0),
  convenio       numeric(12, 2) not null default 0 check (convenio >= 0),
  pix            numeric(12, 2) not null default 0 check (pix >= 0),
  venda_sistema  numeric(12, 2) not null default 0 check (venda_sistema >= 0),
  sangria        numeric(12, 2) not null default 0 check (sangria >= 0),
  observacao     text,
  criado_por     uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (loja_id, data)
);

create trigger fechamentos_atualizado_em before update on public.fechamentos
  for each row execute function public.marcar_atualizacao();

alter table public.fechamentos enable row level security;

create policy "membro vê os fechamentos da loja" on public.fechamentos
  for select to authenticated using (public.sou_membro(loja_id));
create policy "membro lança fechamentos na loja" on public.fechamentos
  for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro corrige fechamentos da loja" on public.fechamentos
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
create policy "membro apaga fechamentos da loja" on public.fechamentos
  for delete to authenticated using (public.sou_membro(loja_id));

revoke all on public.fechamentos from anon;
grant select, insert, update, delete on public.fechamentos to authenticated;
