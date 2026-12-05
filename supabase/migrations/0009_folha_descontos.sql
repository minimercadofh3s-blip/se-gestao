-- SE Gestão · etapa 9 do banco de dados
-- Folha do mês: separa "Faltas e atrasos" e "Desconto mercado" (compras dos funcionários na loja, descontadas no holerite).
-- Pode rodar mais de uma vez sem problema.

alter table public.folha_mes add column if not exists faltas numeric(12,2) not null default 0;
alter table public.folha_mes add column if not exists desconto_mercado numeric(12,2) not null default 0;
