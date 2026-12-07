-- Etapa 20: checklist do relatório da semana (Banco › Conciliação).
-- Cada item que o site aponta na semana (boleto que não saiu, antecipação, dinheiro sem depósito…) guarda a resposta do gestor:
-- ok (confere) ou nao (não confere), com um comentário opcional.
create table if not exists public.conciliacao_checks (
  loja_id     uuid not null references public.lojas(id) on delete cascade,
  semana      date not null,            -- primeiro dia da semana
  chave       text not null,            -- qual item (ex.: "aberto|<id do boleto>", "dinheiro")
  resposta    text not null check (resposta in ('ok', 'nao')),
  comentario  text,
  por         text,
  em          timestamptz not null default now(),
  primary key (loja_id, semana, chave)
);

alter table public.conciliacao_checks enable row level security;
drop policy if exists "membro vê o checklist" on public.conciliacao_checks;
drop policy if exists "gestor grava o checklist" on public.conciliacao_checks;
drop policy if exists "gestor altera o checklist" on public.conciliacao_checks;
drop policy if exists "gestor apaga do checklist" on public.conciliacao_checks;
create policy "membro vê o checklist" on public.conciliacao_checks for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor grava o checklist" on public.conciliacao_checks for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor altera o checklist" on public.conciliacao_checks for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga do checklist" on public.conciliacao_checks for delete to authenticated using (public.sou_gestor(loja_id));
revoke all on public.conciliacao_checks from anon;
grant select, insert, update, delete on public.conciliacao_checks to authenticated;
