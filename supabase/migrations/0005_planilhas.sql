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
