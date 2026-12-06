-- SE Gestão · etapa 15 do banco de dados
-- Cria:
--   metas_mes        as metas que o gestor define para cada mês e o foco do mês
--                    (todos da loja veem; só dono e gerente definem);
--   previsao_semana  a capacidade de pagamento prevista no começo de cada semana, guardada sozinha pelo
--                    Painel, para no fechamento comparar "previsto × aconteceu" (acertos e desvios).
-- Pode rodar mais de uma vez sem problema.
--
-- "valores" guarda uma meta por indicador, por exemplo:
--   {"venda": 140000, "ticket": 19.5, "clientes": 260, "margem": 0.24, "cmv": 0.70, "caixa": 50, "sobra": 8000}
-- (margem e cmv em fração: 0.24 = 24%). Indicador sem meta simplesmente não aparece.

create table if not exists public.metas_mes (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  mes         text not null check (mes ~ '^\d{4}-\d{2}$'),
  foco        text not null default '',
  valores     jsonb not null default '{}'::jsonb,
  por         text,
  atualizado  timestamptz not null default now(),
  primary key (loja_id, mes)
);

alter table public.metas_mes enable row level security;
drop policy if exists "membro vê as metas" on public.metas_mes;
drop policy if exists "gestor grava metas" on public.metas_mes;
drop policy if exists "gestor altera metas" on public.metas_mes;
drop policy if exists "gestor apaga metas" on public.metas_mes;
create policy "membro vê as metas" on public.metas_mes for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor grava metas" on public.metas_mes for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera metas" on public.metas_mes for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga metas" on public.metas_mes for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.metas_mes from anon;
grant select, insert, update, delete on public.metas_mes to authenticated;

create table if not exists public.previsao_semana (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  semana      date not null,              -- segunda-feira da semana
  previsto    jsonb not null,             -- {"entra":..,"boletos":..,"fixas":..,"outras":..,"saldo_ini":..,"saldo_fim":..,"menor":..}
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
