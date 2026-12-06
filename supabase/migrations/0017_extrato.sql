-- SE Gestão · etapa 17 do banco de dados: extrato do banco anexado no site (Banco › Conciliação).
-- Cria:
--   extrato_lancamentos  cada lançamento do extrato OFX do Itaú (o mesmo lançamento em dois arquivos não entra duas vezes);
--                        "grupo" guarda a resposta do gestor para aquele lançamento (vazio = classificação automática);
--   extrato_regras       o que o gestor respondeu para um nome ("FULANO" = pró-labore): vale para os próximos extratos.
-- O saldo de cada dia do extrato vai para a tabela saldos_banco (etapa 2), que já existe.
-- Pode rodar mais de uma vez sem problema.

create table if not exists public.extrato_lancamentos (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  chave       text not null,                 -- data | valor | descrição | ocorrência
  data        date not null,
  valor       numeric(12, 2) not null,
  descricao   text not null,
  grupo       text,
  nota        text,
  por         text,
  criado_em   timestamptz not null default now(),
  primary key (loja_id, chave)
);
create index if not exists extrato_lancamentos_loja_data on public.extrato_lancamentos (loja_id, data);

alter table public.extrato_lancamentos enable row level security;
drop policy if exists "membro vê o extrato" on public.extrato_lancamentos;
drop policy if exists "gestor anexa o extrato" on public.extrato_lancamentos;
drop policy if exists "gestor classifica o extrato" on public.extrato_lancamentos;
drop policy if exists "gestor apaga do extrato" on public.extrato_lancamentos;
create policy "membro vê o extrato" on public.extrato_lancamentos for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor anexa o extrato" on public.extrato_lancamentos for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor classifica o extrato" on public.extrato_lancamentos for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga do extrato" on public.extrato_lancamentos for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.extrato_lancamentos from anon;
grant select, insert, update, delete on public.extrato_lancamentos to authenticated;

create table if not exists public.extrato_regras (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  nome        text not null,
  grupo       text not null,
  por         text,
  atualizado  timestamptz not null default now(),
  primary key (loja_id, nome)
);

alter table public.extrato_regras enable row level security;
drop policy if exists "membro vê as regras do extrato" on public.extrato_regras;
drop policy if exists "gestor grava regra do extrato" on public.extrato_regras;
drop policy if exists "gestor altera regra do extrato" on public.extrato_regras;
drop policy if exists "gestor apaga regra do extrato" on public.extrato_regras;
create policy "membro vê as regras do extrato" on public.extrato_regras for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor grava regra do extrato" on public.extrato_regras for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera regra do extrato" on public.extrato_regras for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga regra do extrato" on public.extrato_regras for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.extrato_regras from anon;
grant select, insert, update, delete on public.extrato_regras to authenticated;
