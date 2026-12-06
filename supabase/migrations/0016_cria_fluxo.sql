-- SE Gestão · etapa 16 do banco de dados: Cria Fluxo (geração de caixa).
-- Cria:
--   cria_fluxo_config      parâmetros da loja: saldo de abertura, meta de geração (% da venda),
--                          pró-labore orçado por semana e as reservas (só dono e gerente alteram);
--   pagamentos_especie     fornecedor pago com o dinheiro do caixa (o valor ganha dono e não vira quebra);
--   saidas_classificadas   classificação das saídas do extrato que não estavam no orçamento da semana;
--   previsao_semana        (se ainda não existir, da etapa 15) a meta guardada no começo de cada semana.
-- Pode rodar mais de uma vez sem problema.

create table if not exists public.cria_fluxo_config (
  loja_id           uuid primary key references public.lojas(id) on delete cascade,
  abertura          date,
  saldo_banco       numeric(12, 2),
  caixa_fisico      numeric(12, 2),
  pct_meta          numeric(6, 4) not null default 0.05 check (pct_meta >= 0 and pct_meta <= 1),
  prolabore_semana  numeric(12, 2) not null default 0 check (prolabore_semana >= 0),
  reserva_min       numeric(12, 2) not null default 7000 check (reserva_min >= 0),
  reserva_seg       numeric(12, 2) not null default 20000 check (reserva_seg >= 0),
  por               text,
  atualizado        timestamptz not null default now()
);

alter table public.cria_fluxo_config enable row level security;
drop policy if exists "membro vê os parâmetros" on public.cria_fluxo_config;
drop policy if exists "gestor grava os parâmetros" on public.cria_fluxo_config;
drop policy if exists "gestor altera os parâmetros" on public.cria_fluxo_config;
create policy "membro vê os parâmetros" on public.cria_fluxo_config for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor grava os parâmetros" on public.cria_fluxo_config for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera os parâmetros" on public.cria_fluxo_config for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
revoke all on public.cria_fluxo_config from anon;
grant select, insert, update on public.cria_fluxo_config to authenticated;

create table if not exists public.pagamentos_especie (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  data        date not null,
  fornecedor  text not null check (length(fornecedor) between 1 and 120),
  valor       numeric(12, 2) not null check (valor > 0),
  por         text,
  criado_em   timestamptz not null default now()
);
create index if not exists pagamentos_especie_loja_data on public.pagamentos_especie (loja_id, data);

alter table public.pagamentos_especie enable row level security;
drop policy if exists "membro vê pagamentos em espécie" on public.pagamentos_especie;
drop policy if exists "membro lança pagamentos em espécie" on public.pagamentos_especie;
drop policy if exists "membro apaga pagamentos em espécie" on public.pagamentos_especie;
create policy "membro vê pagamentos em espécie" on public.pagamentos_especie for select to authenticated using (public.sou_membro(loja_id));
create policy "membro lança pagamentos em espécie" on public.pagamentos_especie for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro apaga pagamentos em espécie" on public.pagamentos_especie for delete to authenticated using (public.sou_membro(loja_id));
revoke all on public.pagamentos_especie from anon;
grant select, insert, delete on public.pagamentos_especie to authenticated;

create table if not exists public.saidas_classificadas (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  chave       text not null,               -- data + valor + descrição do extrato (identifica o lançamento)
  semana      date not null,               -- segunda-feira da semana
  data        date not null,
  descricao   text not null,
  valor       numeric(12, 2) not null,
  tipo        text not null check (tipo in ('Pró-labore', 'Despesa operacional', 'Compra de mercadoria', 'Despesa pessoal', 'Empréstimo')),
  por         text,
  atualizado  timestamptz not null default now(),
  primary key (loja_id, chave)
);

alter table public.saidas_classificadas enable row level security;
drop policy if exists "membro vê as classificações" on public.saidas_classificadas;
drop policy if exists "gestor classifica" on public.saidas_classificadas;
drop policy if exists "gestor reclassifica" on public.saidas_classificadas;
drop policy if exists "gestor apaga classificação" on public.saidas_classificadas;
create policy "membro vê as classificações" on public.saidas_classificadas for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor classifica" on public.saidas_classificadas for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor reclassifica" on public.saidas_classificadas for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga classificação" on public.saidas_classificadas for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.saidas_classificadas from anon;
grant select, insert, update, delete on public.saidas_classificadas to authenticated;

-- Meta guardada no começo de cada semana (igual à etapa 15; não muda nada se já existir).
create table if not exists public.previsao_semana (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  semana      date not null,
  previsto    jsonb not null,
  gravado     timestamptz not null default now(),
  primary key (loja_id, semana)
);
alter table public.previsao_semana enable row level security;
drop policy if exists "membro vê a previsão da semana" on public.previsao_semana;
drop policy if exists "membro grava a previsão da semana" on public.previsao_semana;
create policy "membro vê a previsão da semana" on public.previsao_semana for select to authenticated using (public.sou_membro(loja_id));
create policy "membro grava a previsão da semana" on public.previsao_semana for insert to authenticated with check (public.sou_membro(loja_id));
revoke all on public.previsao_semana from anon;
grant select, insert on public.previsao_semana to authenticated;
