-- SE Gestão · TUDO DE UMA VEZ: etapas 3, 4, histórico do fluxo e etapa 5.
-- Pode rodar mesmo que alguma parte já tenha sido rodada antes: não duplica e não apaga nada.
-- Supabase > SQL Editor > cole tudo > Run.
begin;

-- ======================== ETAPA 3 ========================
-- SE Gestão · etapa 3 do banco de dados
-- Cria: fechamentos (o fechamento de caixa de cada dia, como na planilha Fluxo de Caixa).
-- Total conferido = dinheiro + débito + crédito + alimentação + convênio + Pix.
-- Diferença de caixa = total conferido − venda do sistema + sangria.

create table if not exists public.fechamentos (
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

drop trigger if exists fechamentos_atualizado_em on public.fechamentos;
create trigger fechamentos_atualizado_em before update on public.fechamentos
  for each row execute function public.marcar_atualizacao();

alter table public.fechamentos enable row level security;

drop policy if exists "membro vê os fechamentos da loja" on public.fechamentos;
create policy "membro vê os fechamentos da loja" on public.fechamentos
  for select to authenticated using (public.sou_membro(loja_id));
drop policy if exists "membro lança fechamentos na loja" on public.fechamentos;
create policy "membro lança fechamentos na loja" on public.fechamentos
  for insert to authenticated with check (public.sou_membro(loja_id));
drop policy if exists "membro corrige fechamentos da loja" on public.fechamentos;
create policy "membro corrige fechamentos da loja" on public.fechamentos
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
drop policy if exists "membro apaga fechamentos da loja" on public.fechamentos;
create policy "membro apaga fechamentos da loja" on public.fechamentos
  for delete to authenticated using (public.sou_membro(loja_id));

revoke all on public.fechamentos from anon;
grant select, insert, update, delete on public.fechamentos to authenticated;


-- ======================== ETAPA 4 ========================
-- SE Gestão · etapa 4 do banco de dados
-- Acrescenta ao fechamento do dia as colunas da planilha Fluxo de Caixa:
-- compras realizadas, custo fixo e conta variável (lançados à mão até o módulo Compras ficar pronto).
alter table public.fechamentos
  add column if not exists compras        numeric(12, 2) not null default 0 check (compras >= 0),
  add column if not exists custo_fixo     numeric(12, 2) not null default 0 check (custo_fixo >= 0),
  add column if not exists conta_variavel numeric(12, 2) not null default 0 check (conta_variavel >= 0);

-- Venda total de meses que não têm o fechamento dia a dia (ex.: setembro/2026).
-- Usada só para a "venda prevista do mês" (média dos 3 meses anteriores).
create table if not exists public.vendas_mes (
  loja_id    uuid not null references public.lojas(id) on delete cascade,
  mes        date not null check (extract(day from mes) = 1),
  venda      numeric(12, 2) not null check (venda >= 0),
  criado_em  timestamptz not null default now(),
  primary key (loja_id, mes)
);
alter table public.vendas_mes enable row level security;
drop policy if exists "membro vê as vendas do mês" on public.vendas_mes;
create policy "membro vê as vendas do mês" on public.vendas_mes
  for select to authenticated using (public.sou_membro(loja_id));
drop policy if exists "membro lança as vendas do mês" on public.vendas_mes;
create policy "membro lança as vendas do mês" on public.vendas_mes
  for insert to authenticated with check (public.sou_membro(loja_id));
drop policy if exists "membro corrige as vendas do mês" on public.vendas_mes;
create policy "membro corrige as vendas do mês" on public.vendas_mes
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
revoke all on public.vendas_mes from anon;
grant select, insert, update on public.vendas_mes to authenticated;


-- ======================== HISTÓRICO ========================
-- Histórico do Fluxo de Caixa (planilha Fluxo Caixa Santo André): outubro, novembro e 01 a 03/12/2026.
-- Rode depois das etapas 3 e 4 (0003_fechamentos.sql e 0004_fechamentos_compras_custos.sql).
-- Pode rodar mais de uma vez: não duplica. Se o dia já existe, só completa compras, custo fixo e conta variável.
-- Compras: no domingo a planilha mostra o total da semana; aqui o domingo fica 0 e o sistema soma a semana sozinho.
insert into public.fechamentos (loja_id, data, dinheiro, debito, credito, alimentacao, convenio, pix, venda_sistema, sangria, compras, custo_fixo, conta_variavel)
select l.id, v.data::date, v.dinheiro, v.debito, v.credito, v.alimentacao, v.convenio, v.pix, v.venda_sistema, v.sangria, v.compras, v.custo_fixo, v.conta_variavel
from public.lojas l
cross join (values
  ('2026-10-01', 1005.00, 1937.40, 532.22, 323.45, 167.45, 678.72, 4758.97, 90.00, 4408.73, 0, 15),
  ('2026-10-02', 966.00, 1976.76, 654.74, 310.18, 203.91, 411.64, 4774.36, 150.00, 2721.00, 0, 0),
  ('2026-10-03', 1240.00, 2351.15, 721.93, 456.50, 24.86, 410.63, 5312.56, 128.50, 4272.12, 0, 128.50),
  ('2026-10-04', 850.00, 1972.94, 562.79, 252.55, 39.63, 272.95, 3984.54, 0, 0, 2443.00, 850.00),
  ('2026-10-05', 1010.00, 1717.22, 808.32, 279.12, 62.06, 520.55, 4481.02, 19.13, 3462.52, 500, 0),
  ('2026-10-06', 660.00, 1687.47, 776.57, 284.11, 38.95, 557.79, 4316.85, 327.60, 3756.91, 150, 215.50),
  ('2026-10-07', 680.00, 2278.76, 453.27, 277.85, 21.05, 618.07, 4340.46, 99.46, 2320.11, 800, 99.46),
  ('2026-10-08', 860.00, 2103.23, 799.58, 298.09, 75.48, 486.45, 4715.68, 38.80, 420.08, 0, 38.80),
  ('2026-10-09', 765.00, 2263.82, 715.52, 98.81, 98.15, 351.64, 4436.47, 170.00, 2904.22, 0, 170),
  ('2026-10-10', 962.00, 1829.76, 622.47, 272.74, 139.56, 513.06, 4381.39, 50.00, 5365.42, 99.46, 50),
  ('2026-10-11', 720.00, 1371.10, 480.13, 165.54, 51.59, 195.86, 2980.67, 0, 0, 0, 0),
  ('2026-10-12', 410.00, 1207.69, 460.18, 72.50, 28.41, 160.17, 2735.75, 400.00, 0, 0, 400),
  ('2026-10-13', 520.00, 1775.93, 863.81, 361.26, 117.74, 548.82, 4533.52, 314.70, 1526.50, 310.79, 138.70),
  ('2026-10-14', 1140.00, 1533.89, 547.33, 60.22, 51.89, 539.74, 3726.21, 83.40, 5142.68, 0, 27.40),
  ('2026-10-15', 805.00, 2029.27, 660.61, 370.01, 93.41, 371.33, 4545.40, 248.95, 3257.14, 3900, 217.50),
  ('2026-10-16', 820.00, 1612.43, 577.90, 390.15, 41.61, 353.84, 3833.33, 20.00, 4280.26, 0, 20),
  ('2026-10-17', 1100.00, 2071.55, 603.33, 460.45, 136.76, 401.47, 4830.82, 0, 2689.88, 0, 0),
  ('2026-10-18', 700.00, 1491.42, 713.92, 320.09, 66.71, 437.75, 3819.85, 0, 0, 0, 0),
  ('2026-10-19', 1080.00, 1799.74, 743.48, 317.34, 110.03, 348.96, 4420.49, 0, 1534.97, 0, 0),
  ('2026-10-20', 1020.00, 1661.44, 607.14, 144.88, 63.84, 537.71, 4048.17, 178.00, 3864.93, 7959.90, 0),
  ('2026-10-21', 520.00, 1862.77, 761.09, 168.16, 67.78, 599.40, 4155.87, 218.20, 5460.84, 0, 122),
  ('2026-10-22', 895.00, 1797.01, 566.28, 105.44, 110.38, 431.30, 4027.55, 175.00, 6977.52, 0, 0),
  ('2026-10-23', 900.00, 2070.06, 928.10, 58.77, 139.94, 347.72, 4332.45, 87.20, 3201.71, 0, 0),
  ('2026-10-24', 1110.00, 2316.87, 872.94, 224.54, 141.44, 302.34, 4973.26, 50.00, 2185.43, 0, 50),
  ('2026-10-25', 976.77, 2050.04, 1137.19, 208.69, 261.07, 839.31, 5507.52, 5.98, 0, 0, 210),
  ('2026-10-26', 960.00, 1921.25, 532.27, 145.36, 78.56, 564.90, 3886.29, 0, 483.00, 750, 0),
  ('2026-10-27', 1110.00, 1694.33, 516.55, 148.88, 104.59, 674.20, 4426.83, 117.00, 4123.84, 0, 0),
  ('2026-10-28', 445.00, 1352.94, 536.36, 194.69, 113.59, 469.65, 3389.93, 379.90, 1915.49, 0, 36),
  ('2026-10-29', 640.00, 1977.92, 565.30, 177.83, 287.28, 348.26, 4063.21, 75.00, 3080.91, 257, 0),
  ('2026-10-30', 1120.00, 1668.74, 789.64, 769.94, 148.92, 606.04, 5094.97, 0, 2328.34, 5316.32, 0),
  ('2026-10-31', 1050.00, 1896.84, 766.51, 242.95, 203.97, 425.84, 4601.98, 0, 2883.79, 0, 0),
  ('2026-11-01', 714.00, 1627.61, 913.31, 456.93, 16.48, 165.49, 3898.12, 0, 0, 0, 0),
  ('2026-11-02', 683.00, 1588.07, 442.44, 217.62, 133.70, 284.36, 3359.50, 0, 0, 0, 0),
  ('2026-11-03', 730.00, 1908.76, 457.82, 263.07, 122.76, 572.66, 4117.67, 52.70, 4151.84, 0, 52.70),
  ('2026-11-04', 730.00, 1705.82, 588.09, 248.10, 194.44, 592.42, 4171.96, 104.00, 913.72, 0, 104),
  ('2026-11-05', 790.00, 1777.54, 665.09, 291.98, 141.83, 478.51, 4238.42, 0, 1953.99, 0, 0),
  ('2026-11-06', 1023.00, 1961.09, 625.17, 384.63, 87.02, 444.27, 4494.34, 75.00, 2895.25, 398.40, 0),
  ('2026-11-07', 500.00, 1650.91, 699.60, 541.59, 85.22, 411.07, 4280.53, 410.00, 1943.73, 0, 65),
  ('2026-11-08', 689.00, 2129.88, 708.98, 445.28, 34.49, 279.88, 4271.97, 0, 0, 0, 0),
  ('2026-11-09', 598.00, 1874.70, 469.04, 247.38, 85.93, 669.92, 4212.57, 264.62, 5566.77, 0, 210),
  ('2026-11-10', 626.00, 1962.92, 596.20, 202.47, 149.46, 579.47, 4444.31, 299.00, 3436.05, 0, 0),
  ('2026-11-11', 795.00, 1474.58, 675.41, 418.03, 66.37, 660.99, 4127.48, 0, 4797.37, 0, 0),
  ('2026-11-12', 852.00, 1661.09, 658.11, 382.02, 181.71, 437.10, 4161.72, 0, 3151.16, 0, 0),
  ('2026-11-13', 1011.00, 1932.48, 883.50, 223.89, 91.56, 519.37, 4724.21, 169.92, 2483.34, 0, 10),
  ('2026-11-14', 985.00, 1629.57, 435.51, 377.20, 122.96, 412.63, 4221.96, 224.00, 2774.94, 0, 175),
  ('2026-11-15', 374.00, 1763.54, 798.58, 269.09, 74.80, 348.85, 3926.41, 260.00, 0, 0, 260),
  ('2026-11-16', 1008.00, 1807.99, 863.58, 369.86, 98.46, 782.55, 4931.71, 15.00, 1010.07, 0, 0),
  ('2026-11-17', 730.00, 1821.31, 780.27, 180.18, 121.09, 458.34, 4169.61, 28.00, 4132.74, 0, 0),
  ('2026-11-18', 619.00, 2329.15, 813.07, 100.51, 72.40, 339.82, 4378.87, 146.50, 1719.69, 0, 146.50),
  ('2026-11-19', 770.00, 1901.23, 779.87, 179.57, 318.61, 579.03, 4613.81, 75.00, 3222.91, 409.87, 0),
  ('2026-11-20', 613.00, 1344.25, 451.55, 196.17, 209.02, 230.65, 3143.36, 22.89, 2890.78, 0, 0),
  ('2026-11-21', 940.00, 1959.44, 968.96, 146.87, 34.76, 429.14, 4500.34, 66.00, 2037.17, 0, 66),
  ('2026-11-22', 706.00, 1814.60, 368.48, 237.25, 26.49, 193.73, 3350.08, 0, 0, 0, 0),
  ('2026-11-23', 400.00, 1621.99, 559.93, 183.88, 62.04, 669.73, 3604.69, 0, 1410.75, 1090.35, 0),
  ('2026-11-24', 460.00, 1979.12, 934.59, 94.55, 70.11, 682.53, 4920.41, 386.20, 3066.56, 0, 210),
  ('2026-11-25', 726.00, 1652.79, 670.37, 140.10, 83.09, 602.62, 4323.12, 426.33, 3527.77, 0, 0),
  ('2026-11-26', 432.00, 1739.56, 744.24, 97.66, 135.77, 597.54, 4188.21, 421.00, 5906.69, 0, 0),
  ('2026-11-27', 920.00, 2001.93, 752.23, 382.96, 33.70, 610.44, 4714.67, 0, 11553.74, 0, 0),
  ('2026-11-28', 385.00, 2260.52, 725.45, 332.76, 265.55, 187.56, 4796.72, 500.50, 4726.92, 0, 50),
  ('2026-11-29', 754.99, 1440.50, 787.70, 245.17, 0, 157.17, 3383.63, 0, 0, 0, 0),
  ('2026-11-30', 900.00, 2134.03, 667.77, 192.39, 34.79, 1639.84, 5543.39, 0, 797.59, 0, 0),
  ('2026-12-01', 910.00, 1986.08, 863.37, 537.02, 65.54, 569.90, 4715.44, 16.00, 1826.21, 0, 16),
  ('2026-12-02', 700.00, 1934.89, 441.83, 511.10, 105.73, 511.66, 4521.84, 255.25, 6832.87, 0, 227.25),
  ('2026-12-03', 830.00, 1609.42, 582.10, 467.14, 54.49, 618.71, 4226.26, 75.00, 594.00, 0, 0)
) as v(data, dinheiro, debito, credito, alimentacao, convenio, pix, venda_sistema, sangria, compras, custo_fixo, conta_variavel)
where l.cnpj = '52.557.495/0001-58'
on conflict (loja_id, data) do update
  set compras = excluded.compras, custo_fixo = excluded.custo_fixo, conta_variavel = excluded.conta_variavel;

-- Setembro/2026 não tem fechamento dia a dia na planilha: guarda só o total do mês.
insert into public.vendas_mes (loja_id, mes, venda)
select id, '2026-09-01', 123540.29 from public.lojas where cnpj = '52.557.495/0001-58'
on conflict (loja_id, mes) do update set venda = excluded.venda;


-- ======================== ETAPA 5 ========================
-- SE Gestão · etapa 5 do banco de dados
-- Liga o sistema às planilhas do Google da loja (só leitura).
-- planilhas_loja: qual planilha alimenta cada parte do sistema e quando foi lida pela última vez.
-- fechamentos.origem: se o dia foi lançado no site ou veio da planilha.
-- fechamentos.hash_planilha: "impressão digital" do dia na planilha. O sistema só regrava o dia
--   quando a planilha muda; assim, uma correção feita no site não é apagada pela planilha antiga.

create table if not exists public.planilhas_loja (
  loja_id        uuid not null references public.lojas(id) on delete cascade,
  tipo           text not null check (tipo in ('fluxo')),
  planilha_id    text not null,
  ultima_leitura timestamptz,
  ultimo_erro    text,
  primary key (loja_id, tipo)
);
alter table public.planilhas_loja enable row level security;
drop policy if exists "membro vê as planilhas da loja" on public.planilhas_loja;
create policy "membro vê as planilhas da loja" on public.planilhas_loja
  for select to authenticated using (public.sou_membro(loja_id));
drop policy if exists "membro registra a leitura da planilha" on public.planilhas_loja;
create policy "membro registra a leitura da planilha" on public.planilhas_loja
  for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
revoke all on public.planilhas_loja from anon;
grant select, update (ultima_leitura, ultimo_erro) on public.planilhas_loja to authenticated;

alter table public.fechamentos
  add column if not exists origem        text not null default 'site' check (origem in ('site', 'planilha')),
  add column if not exists hash_planilha text;

-- Planilha Fluxo Caixa Santo André da Loja 2.
insert into public.planilhas_loja (loja_id, tipo, planilha_id)
select id, 'fluxo', '1eIOJ47BCa6gQzKBiWH4P8eB8eIS8GeIvECB_hA7N4XY' from public.lojas where cnpj = '52.557.495/0001-58'
on conflict (loja_id, tipo) do update set planilha_id = excluded.planilha_id;

commit;
