-- SE Gestão · etapa 14 do banco de dados
-- 1. Boletos ganham:
--    - categoria: Mercadoria (fornecedor) ou o grupo da despesa (Contas de consumo, Imóvel, Impostos…);
--    - conta: qual conta é (Energia elétrica, Água e esgoto, Aluguel…), para ver o histórico de cada uma;
--    - competencia: mês de consumo (1º dia do mês). Energia de novembro paga em dezembro é custo de novembro.
-- 2. Anexos: fatura, comprovante ou outro arquivo (foto ou PDF) de cada conta, guardados numa pasta fechada.
--    Se o boleto for apagado, o arquivo continua guardado (vira arquivo solto da loja, não se perde).
-- Não é dado pessoal: todos da loja veem, como os boletos. Pode rodar mais de uma vez sem problema.

alter table public.boletos add column if not exists categoria   text not null default 'Mercadoria';
alter table public.boletos add column if not exists conta       text;
alter table public.boletos add column if not exists competencia date;
create index if not exists boletos_loja_conta_idx on public.boletos (loja_id, conta, competencia);

create table if not exists public.anexos (
  id         uuid primary key default gen_random_uuid(),
  loja_id    uuid not null references public.lojas(id) on delete cascade,
  boleto_id  uuid references public.boletos(id) on delete set null,
  tipo       text not null default 'fatura' check (tipo in ('fatura', 'comprovante', 'outro')),
  descricao  text,            -- ex.: "ENEL · Energia elétrica · nov/2026" (fica mesmo se o boleto sumir)
  caminho    text not null unique,
  nome       text not null,
  tamanho    integer,
  por        text,
  criado_em  timestamptz not null default now()
);
create index if not exists anexos_loja_boleto_idx on public.anexos (loja_id, boleto_id);

alter table public.anexos enable row level security;
drop policy if exists "membro vê os anexos" on public.anexos;
drop policy if exists "membro grava anexos" on public.anexos;
drop policy if exists "membro altera anexos" on public.anexos;
drop policy if exists "membro apaga anexos" on public.anexos;
create policy "membro vê os anexos" on public.anexos for select to authenticated using (public.sou_membro(loja_id));
create policy "membro grava anexos" on public.anexos for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro altera anexos" on public.anexos for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
create policy "membro apaga anexos" on public.anexos for delete to authenticated using (public.sou_membro(loja_id));
revoke all on public.anexos from anon;
grant select, insert, update, delete on public.anexos to authenticated;

-- Pasta fechada dos arquivos. Cada arquivo fica em <loja_id>/<aaaa-mm>/<arquivo>. Até 5 MB, foto ou PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- loja_da_pasta() foi criada na etapa 8; recriada aqui para esta etapa rodar sozinha.
create or replace function public.loja_da_pasta(p_nome text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when split_part(p_nome, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_nome, '/', 1)::uuid end;
$$;

drop policy if exists "membro vê os anexos da loja" on storage.objects;
drop policy if exists "membro envia anexos da loja" on storage.objects;
drop policy if exists "membro apaga anexos da loja" on storage.objects;
create policy "membro vê os anexos da loja" on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and public.sou_membro(public.loja_da_pasta(name)));
create policy "membro envia anexos da loja" on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and public.sou_membro(public.loja_da_pasta(name)));
create policy "membro apaga anexos da loja" on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and public.sou_membro(public.loja_da_pasta(name)));

notify pgrst, 'reload schema';
