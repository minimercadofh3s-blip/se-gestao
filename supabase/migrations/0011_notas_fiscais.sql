-- SE Gestão · etapa 11 do banco de dados
-- Cria: notas_fiscais (NF-e de compra emitidas contra a loja, lidas do XML) e fornecedores_cnpj
-- (o nome que a loja usa para cada CNPJ de fornecedor). Pasta fechada "notas" para guardar os XML.
-- Não é dado pessoal: todos da loja veem, como os boletos. Pode rodar mais de uma vez sem problema.

create table if not exists public.notas_fiscais (
  loja_id        uuid not null references public.lojas(id) on delete cascade,
  chave          text not null check (chave ~ '^[0-9]{44}$'),
  numero         text not null,
  serie          text,
  emissao        date,
  cnpj_emitente  text not null,
  emitente       text not null,
  fantasia       text,
  valor          numeric(12,2) not null default 0,
  parcelas       jsonb not null default '[]'::jsonb,  -- [{numero, vencimento, valor}]
  itens          integer not null default 0,
  formas         text[] not null default '{}',
  situacao       text not null default 'pendente' check (situacao in ('pendente', 'chegou', 'nao_recebida')),
  conferida_em   timestamptz,
  origem         text not null default 'xml' check (origem in ('xml', 'sefaz')),
  arquivo        text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  primary key (loja_id, chave)
);
create index if not exists notas_fiscais_emissao_idx on public.notas_fiscais (loja_id, emissao);

create table if not exists public.fornecedores_cnpj (
  loja_id       uuid not null references public.lojas(id) on delete cascade,
  cnpj          text not null check (cnpj ~ '^[0-9]{11,14}$'),
  nome          text not null,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, cnpj)
);

drop trigger if exists notas_fiscais_atualizado_em on public.notas_fiscais;
create trigger notas_fiscais_atualizado_em before update on public.notas_fiscais
  for each row execute function public.marcar_atualizacao();
drop trigger if exists fornecedores_cnpj_atualizado_em on public.fornecedores_cnpj;
create trigger fornecedores_cnpj_atualizado_em before update on public.fornecedores_cnpj
  for each row execute function public.marcar_atualizacao();

alter table public.notas_fiscais enable row level security;
alter table public.fornecedores_cnpj enable row level security;
drop policy if exists "membro vê as notas" on public.notas_fiscais;
drop policy if exists "membro grava notas" on public.notas_fiscais;
drop policy if exists "membro altera notas" on public.notas_fiscais;
drop policy if exists "membro apaga notas" on public.notas_fiscais;
create policy "membro vê as notas" on public.notas_fiscais for select to authenticated using (public.sou_membro(loja_id));
create policy "membro grava notas" on public.notas_fiscais for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro altera notas" on public.notas_fiscais for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
create policy "membro apaga notas" on public.notas_fiscais for delete to authenticated using (public.sou_membro(loja_id));
drop policy if exists "membro vê fornecedores" on public.fornecedores_cnpj;
drop policy if exists "membro grava fornecedores" on public.fornecedores_cnpj;
drop policy if exists "membro altera fornecedores" on public.fornecedores_cnpj;
create policy "membro vê fornecedores" on public.fornecedores_cnpj for select to authenticated using (public.sou_membro(loja_id));
create policy "membro grava fornecedores" on public.fornecedores_cnpj for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro altera fornecedores" on public.fornecedores_cnpj for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
revoke all on public.notas_fiscais, public.fornecedores_cnpj from anon;
grant select, insert, update, delete on public.notas_fiscais to authenticated;
grant select, insert, update on public.fornecedores_cnpj to authenticated;

-- Pasta fechada para os XML (só a própria loja; até 2 MB por arquivo).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notas', 'notas', false, 2097152, array['text/xml', 'application/xml'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "membro vê os xml" on storage.objects;
drop policy if exists "membro envia xml" on storage.objects;
create policy "membro vê os xml" on storage.objects for select to authenticated
  using (bucket_id = 'notas' and public.sou_membro(public.loja_da_pasta(name)));
create policy "membro envia xml" on storage.objects for insert to authenticated
  with check (bucket_id = 'notas' and public.sou_membro(public.loja_da_pasta(name)));
