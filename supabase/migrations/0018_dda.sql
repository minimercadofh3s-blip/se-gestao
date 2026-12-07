-- SE Gestão · etapa 18 do banco de dados: conferência do DDA em Boletos.
-- Cada boleto ganha "dda_em": o dia em que foi achado na lista do DDA do banco (vazio = ainda não achado).
-- Serve para conciliar o DDA com os boletos lançados: o que ficar sem DDA, a loja investiga o porquê.
-- Não apaga nada. Pode rodar mais de uma vez sem problema.
-- Supabase > SQL Editor > cole tudo > Run.

alter table public.boletos add column if not exists dda_em date;
