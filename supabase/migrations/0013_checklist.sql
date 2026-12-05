-- SE Gestão · etapa 13 do banco de dados
-- Cria: checklist_respostas (o que o gestor respondeu ou marcou como feito no Checklist do dia).
-- Não é dado pessoal: todos da loja veem. Pode rodar mais de uma vez sem problema.

create table if not exists public.checklist_respostas (
  loja_id    uuid not null references public.lojas(id) on delete cascade,
  dia        date not null,
  item       text not null,
  feito      boolean not null default true,
  resposta   text not null default '',
  por        text,
  em         timestamptz not null default now(),
  primary key (loja_id, dia, item)
);

alter table public.checklist_respostas enable row level security;
drop policy if exists "membro vê o checklist" on public.checklist_respostas;
drop policy if exists "membro grava o checklist" on public.checklist_respostas;
drop policy if exists "membro altera o checklist" on public.checklist_respostas;
drop policy if exists "membro apaga do checklist" on public.checklist_respostas;
create policy "membro vê o checklist" on public.checklist_respostas for select to authenticated using (public.sou_membro(loja_id));
create policy "membro grava o checklist" on public.checklist_respostas for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro altera o checklist" on public.checklist_respostas for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
create policy "membro apaga do checklist" on public.checklist_respostas for delete to authenticated using (public.sou_membro(loja_id));
revoke all on public.checklist_respostas from anon;
