# SE Gestão

Sistema de gestão para minimercados e supermercados de bairro.
Primeiro cliente: Mercado Esperança, Loja 2 (Minimercado FH, Santo André).

## Situação atual: versão 0.2

- **Login** com e-mail e senha (Supabase). Sem login, nenhuma página abre.
- **Boletos** lidos do banco de dados da loja, com a regra do próximo dia útil (fim de semana e feriado).
- Os demais módulos ainda mostram os números de exemplo.

## Ligar o site ao banco de dados (uma vez)

1. Na pasta do projeto, crie o arquivo `.env.local` copiando o modelo:

   ```bash
   copy .env.example .env.local
   ```

   (No Mac: `cp .env.example .env.local`.)
2. Abra o `.env.local` no Bloco de Notas e cole o **Project URL** e a **Publishable key** do Supabase.
   Esse arquivo fica só no seu computador e não vai para o GitHub.
3. No Supabase, rode no SQL Editor, nesta ordem: `supabase/migrations/0001_lojas_e_boletos.sql`
   (já feito) e, se quiser dados de exemplo, `supabase/exemplos/boletos_dezembro_2026.sql`.

## Versão 0.1 (só as telas)

- Todas as telas do protótipo aprovado: Painel, Banco (7 sub-abas), Boletos, Compras (3 sub-abas),
  Vendas, Margem, Estoque, Funcionários, DRE e custos (3 sub-abas) e Pessoal.
- Os números são **exemplos** copiados das planilhas em 04/12/2026 (arquivo `src/lib/dados-exemplo.ts`).
  Nomes de funcionários e gastos pessoais foram trocados por nomes genéricos (LGPD).
- Ainda **não** tem: login, banco de dados, importação das planilhas, Assist FH respondendo.

## Como abrir no seu computador

1. Instale o **Node.js** (versão LTS) em https://nodejs.org (é gratuito).
2. Abra o Terminal (Mac) ou o Prompt de Comando (Windows) dentro da pasta `se-gestao`.
3. Na primeira vez, rode:

   ```bash
   npm install
   ```

4. Para abrir o site, rode:

   ```bash
   npm run dev
   ```

5. Abra o navegador em http://localhost:3000. Para parar, aperte `Ctrl + C` no Terminal.

## Tecnologia

- Next.js 16 (React) + TypeScript. O visual segue o protótipo e fica em `src/app/globals.css`;
  o Tailwind já está instalado para as telas novas.
- Cada módulo é uma pasta em `src/app/` (por exemplo `src/app/banco/previsao/page.tsx`).
- Próximas etapas: Supabase (banco de dados e login por loja), Vercel (site no ar em segestao.com.br)
  e Assist FH (API da Anthropic, pelo servidor).
