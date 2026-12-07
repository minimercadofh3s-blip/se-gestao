-- SE Gestão · etapa 19 do banco de dados: código de barras dos boletos e boletos do DDA que não estão lançados no site.
-- 1. Cada boleto ganha "codigo_barras" (44 números): o site mostra a linha digitável com o botão Copiar, para pagar pelo app do banco.
-- Cada vez que o PDF do DDA do Itaú é importado em Boletos, o que está no banco e não está no site fica guardado aqui,
-- com a situação (pendente, em análise, cancelado, suspeita de fraude, não reconhecido, pago por outro meio, lançado) e um comentário de quem analisou.
-- Não é dado pessoal: todos da loja veem, como os boletos. Não apaga nada. Pode rodar mais de uma vez sem problema.
-- Supabase > SQL Editor > cole tudo > Run.

alter table public.boletos add column if not exists codigo_barras text;

-- 2. Boletos do DDA fora do site

create table if not exists public.dda_titulos (
  loja_id        uuid not null references public.lojas(id) on delete cascade,
  codigo         text not null,               -- código de barras do boleto (ou CNPJ | vencimento | valor)
  beneficiario   text not null,
  cnpj           text,
  vencimento     date not null,
  valor          numeric(12, 2) not null,
  documento      text,
  tipo           text,
  proposta       boolean not null default false,
  situacao       text not null default 'pendente'
                 check (situacao in ('pendente', 'analise', 'cancelado', 'fraude', 'nao_reconhecido', 'pago_fora', 'lancado')),
  comentario     text,
  comentado_por  text,
  comentado_em   timestamptz,
  primeiro_em    date not null default current_date,  -- primeira importação em que apareceu
  visto_em       date not null default current_date,  -- última importação em que apareceu
  primary key (loja_id, codigo)
);
-- Situações aceitas (refeito sempre, para valer também se a tabela já existia)
alter table public.dda_titulos drop constraint if exists dda_titulos_situacao_check;
alter table public.dda_titulos add constraint dda_titulos_situacao_check
  check (situacao in ('pendente', 'analise', 'cancelado', 'fraude', 'nao_reconhecido', 'pago_fora', 'lancado'));
create index if not exists dda_titulos_loja_situacao on public.dda_titulos (loja_id, situacao, vencimento);

alter table public.dda_titulos enable row level security;
drop policy if exists "membro vê o DDA" on public.dda_titulos;
drop policy if exists "gestor grava o DDA" on public.dda_titulos;
drop policy if exists "gestor altera o DDA" on public.dda_titulos;
drop policy if exists "gestor apaga do DDA" on public.dda_titulos;
create policy "membro vê o DDA" on public.dda_titulos for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor grava o DDA" on public.dda_titulos for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera o DDA" on public.dda_titulos for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga do DDA" on public.dda_titulos for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.dda_titulos from anon;
grant select, insert, update, delete on public.dda_titulos to authenticated;
