-- SE Gestão · etapa 12 do banco de dados
-- Busca automática das NF-e na Receita com o certificado digital A1 da loja.
-- certificados: o arquivo .pfx e a senha ficam CIFRADOS (a chave de cifra fica só na Vercel, variável CERT_CHAVE).
-- dfe_estado: até onde o site já buscou (NSU) e quando pode buscar de novo (a Receita pede 1 hora entre buscas).
-- Precisa das etapas 7 (sou_gestor) e 11 (notas_fiscais). Pode rodar mais de uma vez sem problema.

create table if not exists public.certificados (
  loja_id       uuid primary key references public.lojas(id) on delete cascade,
  cnpj          text not null,
  titular       text,
  valido_ate    date,
  dados         text not null,          -- .pfx + senha, cifrados (AES-256-GCM)
  enviado_em    timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create table if not exists public.dfe_estado (
  loja_id          uuid primary key references public.lojas(id) on delete cascade,
  ult_nsu          text not null default '0',
  proxima_consulta timestamptz not null default now(),
  ultima_consulta  timestamptz,
  ultimo_status    text,
  atualizado_em    timestamptz not null default now()
);
alter table public.notas_fiscais
  add column if not exists cancelada  boolean not null default false,
  add column if not exists completa   boolean not null default true,
  add column if not exists ciencia_em timestamptz;

drop trigger if exists certificados_atualizado_em on public.certificados;
create trigger certificados_atualizado_em before update on public.certificados for each row execute function public.marcar_atualizacao();
drop trigger if exists dfe_estado_atualizado_em on public.dfe_estado;
create trigger dfe_estado_atualizado_em before update on public.dfe_estado for each row execute function public.marcar_atualizacao();

alter table public.certificados enable row level security;
alter table public.dfe_estado enable row level security;
drop policy if exists "membro usa o certificado" on public.certificados;
drop policy if exists "gestor envia o certificado" on public.certificados;
drop policy if exists "gestor troca o certificado" on public.certificados;
drop policy if exists "gestor apaga o certificado" on public.certificados;
-- Qualquer pessoa da loja pode USAR o certificado (o site busca as notas quando alguém abre o sistema), mas o arquivo
-- está cifrado: só o servidor, com a CERT_CHAVE, consegue abrir. Enviar, trocar e apagar: só dono e gerente.
create policy "membro usa o certificado" on public.certificados for select to authenticated using (public.sou_membro(loja_id));
create policy "gestor envia o certificado" on public.certificados for insert to authenticated with check (public.sou_gestor(loja_id));
create policy "gestor troca o certificado" on public.certificados for update to authenticated using (public.sou_gestor(loja_id)) with check (public.sou_gestor(loja_id));
create policy "gestor apaga o certificado" on public.certificados for delete to authenticated using (public.sou_gestor(loja_id));
drop policy if exists "membro vê a busca" on public.dfe_estado;
drop policy if exists "membro inicia a busca" on public.dfe_estado;
drop policy if exists "membro atualiza a busca" on public.dfe_estado;
create policy "membro vê a busca" on public.dfe_estado for select to authenticated using (public.sou_membro(loja_id));
create policy "membro inicia a busca" on public.dfe_estado for insert to authenticated with check (public.sou_membro(loja_id));
create policy "membro atualiza a busca" on public.dfe_estado for update to authenticated using (public.sou_membro(loja_id)) with check (public.sou_membro(loja_id));
revoke all on public.certificados, public.dfe_estado from anon;
grant select, insert, update, delete on public.certificados to authenticated;
grant select, insert, update on public.dfe_estado to authenticated;
