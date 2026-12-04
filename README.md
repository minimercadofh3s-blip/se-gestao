# SE Gestão

Sistema de gestão para minimercados e supermercados de bairro.
Primeiro cliente: Mercado Esperança, Loja 2 (Minimercado FH, Santo André).

## Situação atual: versão 0.1 (só as telas)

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
