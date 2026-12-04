-- SE Gestão · etapa 6 do banco de dados
-- Liga as planilhas "Compras Santo André <mês>" (aba BASE DE NOTAS) aos Boletos do site.
-- boletos.chave_planilha: qual linha da planilha virou este boleto (vazio = lançado no site).
-- boletos.hash_planilha: impressão digital da linha; o boleto só é regravado quando a linha muda.
-- boletos.pagar_em: quando a planilha manda pagar em outra data (ex.: pago atrasado). Vazio = próximo dia útil.

alter table public.planilhas_loja drop constraint if exists planilhas_loja_tipo_check;
alter table public.planilhas_loja add constraint planilhas_loja_tipo_check
  check (tipo ~ '^(fluxo|compras-[0-9]{4}-(0[1-9]|1[0-2]))$');

drop policy if exists "membro liga planilha na loja" on public.planilhas_loja;
create policy "membro liga planilha na loja" on public.planilhas_loja
  for insert to authenticated with check (public.sou_membro(loja_id));
drop policy if exists "membro desliga planilha da loja" on public.planilhas_loja;
create policy "membro desliga planilha da loja" on public.planilhas_loja
  for delete to authenticated using (public.sou_membro(loja_id));
grant insert (loja_id, tipo, planilha_id), delete on public.planilhas_loja to authenticated;
grant update (planilha_id) on public.planilhas_loja to authenticated;

alter table public.boletos
  add column if not exists origem         text not null default 'site' check (origem in ('site', 'planilha')),
  add column if not exists chave_planilha text,
  add column if not exists hash_planilha  text,
  add column if not exists pagar_em       date;
-- Formas que aparecem na planilha além de Boleto, Pix, Sangria e Dinheiro.
alter table public.boletos drop constraint if exists boletos_forma_check;
alter table public.boletos add constraint boletos_forma_check
  check (forma in ('Boleto', 'Pix', 'Sangria', 'Dinheiro', 'Cartão', 'À vista'));
create unique index if not exists boletos_chave_planilha_idx on public.boletos (loja_id, chave_planilha);

-- Planilhas de compras de novembro e dezembro/2026 da Loja 2.
insert into public.planilhas_loja (loja_id, tipo, planilha_id)
select l.id, v.tipo, v.planilha_id from public.lojas l
cross join (values
  ('compras-2026-11', '1HdIgydXiMrdVIES_mFrNbf5Q7b-zXCN2Qykq6KepzUc'),
  ('compras-2026-12', '1pcEekNHwCsm96Gmezro7pDlGenNMxAJKW0GSAimR3O0')
) as v(tipo, planilha_id)
where l.cnpj = '52.557.495/0001-58'
on conflict (loja_id, tipo) do update set planilha_id = excluded.planilha_id;
