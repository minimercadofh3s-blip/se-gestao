# SE Gestão — instruções do projeto

Este arquivo é lido pelo Claude Code no começo de cada sessão. Ele descreve o que estamos construindo, para quem e com quais regras.

## O que é

SE Gestão é um sistema web de gestão para minimercados e supermercados de bairro. Ele junta, num lugar só, informações que hoje ficam espalhadas em planilhas do Google: banco, boletos, compras, vendas, margem, funcionários e DRE.

- **Primeiro cliente:** Mercado Esperança, Loja 2 (Minimercado FH, Santo André, CNPJ 52.557.495/0001-58).
- **Objetivo futuro:** vender o sistema para outros mercados. Por isso, desde o começo, cada loja tem os dados separados das outras (multi-loja).
- **Domínio:** segestao.com.br (já registrado no Registro.br).
- **Dono do projeto:** não é programador. Explique cada passo em português simples, peça confirmação antes de qualquer coisa que custe dinheiro ou apague dados, e prefira serviços com plano gratuito para começar.

## Referência visual

O arquivo `prototipo-se-gestao.html`, nesta pasta, é o protótipo aprovado pelo dono. Ele define:
- o layout;
- as cores;
- os módulos e sub-abas;
- os textos e os cálculos.

Siga ele de perto. Os números dentro dele são uma cópia das planilhas em 04/12/2026 e servem só de exemplo: no sistema real os dados vêm do banco de dados.

### Design
- **Cor de marca:** laranja Esperança `#ea580c` (com gradiente `#f97316` → `#c2410c`), branco e cinzas quentes. **Nada de azul.**
- **Fonte:** Inter, com números tabulares.
- **Cabeçalho:** branco, com logo "SE", nome "SE Gestão", nome da loja, CNPJ e hora da última atualização.
- **Módulos:** em abas na **horizontal, todos à vista** (o dono não quer menu escondido). No celular, viram uma grade de botões com ícone.
- **Sub-abas:** cada módulo tem as suas, em botões segmentados.
- **Cartões:** sombra suave e cantos de 14px. Indicadores (KPIs) com ícone em quadrado colorido.
- **Etiquetas de status:** Pago, Vence hoje, A vencer, Atrasado, Conciliado, Sobrou, Passou.
- **Celular primeiro:** o dono usa muito pelo celular.

## Módulos

1. **Painel:** indicadores do dia, pendências por gravidade e próximos pagamentos.
2. **Banco**, com o cartão da conta (Itaú, Ag. 6664, C/C 99096-4) e o saldo. Sub-abas:
   - Visão geral
   - Previsão de saldo
   - Conciliação
   - Agenda de pagamentos
   - Recebimentos
   - Fluxo de caixa
   - Caixa da loja
3. **Boletos:** contas a pagar, com filtros (em aberto, vence hoje, 7 dias, atrasados, pagos) e busca.
4. **Compras:** sub-abas Notas lançadas, Roteiro de compras (por semana) e Teto da semana.
5. **Vendas:** comparativo semanal, faturamento diário, clientes e ticket médio. A venda por setor vem do retaguarda.
6. **Margem e preços:** margem real diária, alertas de produto e curva ABC.
7. **Estoque:** estoque parado, inventário rotativo e ovos (ainda a construir).
8. **Funcionários:** custo mensal real por pessoa, admissão, tempo de casa, férias e 13º proporcional.
9. **DRE e custos:** DRE mensal, custos fixos e custos por mês.
10. **Pessoal:** gastos pessoais pagos pela conta da empresa. **Fica separado** e nunca entra nos números da empresa.

**Assist FH:** é a assistente de IA do sistema. Fica num botão flutuante e abre um chat que responde só com os dados da loja, sem inventar números. A identidade visual dela são dois bonequinhos (uma menina e um menino) que representam os filhos do dono.

**Fica de fora do sistema:** escalas, limpeza e manifestos.

## Regras de negócio

- **Débito** cai no banco em D+1 dia útil. Se cair em fim de semana, vai para o próximo dia útil. **Crédito e vale-alimentação** (D+30) **não caem sozinhos no Itaú**: ficam na Cielo até a loja antecipar (confirmado pelo dono em 10/12/2026). Na Conta da empresa só entra a antecipação (o líquido, no dia). **Pix** cai na hora. **Dinheiro e convênio** não entram no banco: o dinheiro paga fornecedores pelo caixa.
- **Boleto que vence em fim de semana ou feriado** é pago no próximo dia útil.
- **CMV provisionado:** 70% da venda prevista. A provisão de compras do mês é a venda prevista × 70%.
- **Teto de compras da semana** (regra da planilha Teto de Gasto, aba Fluxo Semanal; código em `src/lib/tetoCompras.ts`): conta pela semana em que o boleto **vence**. Débito + PIX que entram nessa semana (dia sem fechamento = média do mesmo dia da semana no mês anterior; o real substitui) − contas fixas pelo banco (o crédito e o vale pagam as contas) − compras fixas da semana = limite. As fixas são os fornecedores que vêm toda semana (lista em `src/lib/fixasSemana.ts`: Veneza, Coca-Cola, Canaã, Panco, AAZ, Maestro, Ave e Sabor, Bimbo, ovos, Yakult e torta); o previsto de cada uma é a média real por semana das notas dos 2 meses anteriores, pagas pelo banco, e a nota lançada substitui a média. O resto é variável. Só **80%** do limite vira compra variável; os 20% ficam de reserva (caixa). "Pedido de hoje": chega em ~2 dias úteis, boleto vence 7 dias depois, cabe (débito + PIX do dia − boletos do dia) × 80%. O teto não fica no Cria Fluxo. No relatório da semana, compra ÷ venda até 70% (CMV).
- **Roteiro de compras:**
  - variáveis que vencem numa mesma semana: até R$ 5.000;
  - pagamentos da semana: até R$ 15.500 (Ceasa, ovos e sangria ficam fora);
  - fixas nas semanas de Natal: +15%.
- **Previsão de saldo:** parte do saldo do banco. Soma as entradas previstas (vendas reais e, nos dias futuros, a venda média de cada dia da semana dividida pela participação de cada forma de pagamento). Subtrai os boletos lançados, as compras fixas previstas e a média de outras saídas por dia útil.
- **Margem real:** calculada só com itens de custo confiável. Item com "custo errado" é a caixa lançada como unidade.
- **Diferença de caixa:** total conferido − venda do sistema + sangria.

## Fontes de dados atuais (Google Sheets)

Na primeira fase, o sistema importa destas planilhas. Depois, os lançamentos passam a ser feitos direto no sistema.

| Planilha | ID | O que tem |
|---|---|---|
| Fluxo Caixa Santo André | 1eIOJ47BCa6gQzKBiWH4P8eB8eIS8GeIvECB_hA7N4XY | fechamento diário e formas de pagamento por mês |
| Compras Santo André (um arquivo por mês) | dez: 1pcEekNHwCsm96Gmezro7pDlGenNMxAJKW0GSAimR3O0 | aba BASE DE NOTAS (boletos), RESUMO DIA, FORNECEDORES |
| Teto de Gasto | 1WMOR9mkOPWKm7UEjSRt1kAMpf0I773wpSjCbPOwqve8 | Roteiro Compras, Teto Compras, Fluxo Banco |
| Conciliação Bancária Itaú (um por mês) | nov: 1qKtALWqSQOCzEFyUQjJ-oAlCgTw4xx3BzLXUUZ-bNlE | resumo e semanas |
| Vendas Mercado Esperança – Comparativo | 1An4-FubekQnzJKYcB5K3CvM-0r29raM2Sk4-8DgudVc | diário, mensal, base de dados |
| Relatórios e Painel – Mercado Esperança | 1pV7NouF_2gcgacbknt7y4xaNBXI3oRQjVMCyKXSHV8c | margem diária, alertas, vendas por hora, curva ABC, estoque parado |
| DRE Santo André | 1DJ01u3v4YK_w0HzGbVu-KZ9zV9G3o0qNQVsO5D74tgk | DRE 2026 e premissas |
| Custos Fixos – Empresa do Simples | 1l1URnmPUyyUL5E7we63ohSeSnhMNPKR0aVRdU4_00rY | custos fixos, custo por funcionário, balanço |
| Inventário Rotativo – Dez/2026 | 1JVe1BIbkNbu0x_A7boe2PTVRQ64HTqc8CeCpEv8-2qc | contagem de estoque |

**O retaguarda (sistema de caixa e estoque) é o maqextreme.** Ainda falta descobrir se ele exporta relatórios ou tem integração.

## Tecnologia sugerida

Pode trocar se houver motivo, mas explique ao dono.

- **Next.js (React) + TypeScript**, com Tailwind para o estilo.
- **Supabase:** banco Postgres, login por e-mail e regras de acesso por loja (Row Level Security). Cada tabela tem `loja_id`.
- **Vercel:** hospedagem, com o domínio segestao.com.br apontado para ela.
- **GitHub:** guarda o código.
- **Assist FH:** usa a API da Anthropic pelo servidor, nunca expondo a chave no navegador.

## Regras de trabalho

- **Etapas pequenas.** Ao fim de cada uma, mostre o resultado ao dono e explique o próximo passo.
- **Segredos** (chaves de API, senhas) ficam só em variáveis de ambiente. **Nunca** vão no código nem no GitHub.
- **Dados de pessoas** (CPF, salários) são sensíveis por causa da LGPD: só usuários autorizados da loja veem.
- **Textos da tela:** sempre em português do Brasil, valores no formato R$ 1.234,56 e datas no formato dd/mm/aaaa.
