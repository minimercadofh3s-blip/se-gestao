# Plano do SE Gestão — próximas etapas

Combinado com o dono em 04/12/2026. Atualize este arquivo quando algo for feito ou mudar.

## 1. Notas de compra automáticas (SEFAZ)

1. **Caixa "Notas a conferir"** (Compras › Notas a conferir), com envio de XML na mão para testar.
   - O site lê o XML: fornecedor, número, valor, emissão e duplicatas (boletos).
   - **Nada é lançado sozinho.** Cada nota tem os botões:
     - **Chegou: lançar.** Confere e ajusta boletos (valor e vencimento) antes de salvar.
     - **Ainda não chegou.** Fica "aguardando" e volta no dia seguinte.
     - **Não reconheço / devolvida.** Sai da lista, nada é lançado.
   - A compra entra com a **data da entrega**, não a da emissão, para cair na semana certa do teto e das compras.
   - Aviso de duplicidade se o boleto já foi lançado à mão.
   - Avisos no Painel: notas esperando confirmação; boleto vencendo com nota não confirmada.
   - Só dono e gerente decidem.
2. **Busca automática na SEFAZ**, pela Distribuição DF-e, com o certificado A1 da empresa.
   - O certificado e a senha ficam só nas variáveis de ambiente da Vercel, nunca no código nem no chat.
   - A SEFAZ pede 1 hora de espera quando não há nota nova: buscar 1x por dia e com o botão "Buscar notas agora".
   - Pendente: saber se o certificado A1 (.pfx) está com o dono ou com o contador.

## 2. Checklist diário (não construir antes de receber o checklist atual do dono)

- Levar para o site o checklist que o dono usa hoje no Claude. **Pedir o texto ou um print.**
- Item automático **"Entregas esperadas hoje"**, vindo das notas da SEFAZ: "Coca-Cola NF 45.678 R$ 3.120,00: entregou? Sim / Não / Parcial".
  - **Sim:** lança a compra com a data de hoje, mais os boletos. Assim a compra semanal se preenche sozinha.
  - **Não:** nada é lançado; a pergunta volta amanhã.
  - **Parcial:** ajusta o valor e os boletos antes de lançar.
- Guardar quem respondeu e a que horas.
- Aviso no Painel se o checklist não for respondido até o horário escolhido.

## 3. Banco mais claro

- **Importar o extrato OFX do Itaú** (grátis), com conciliação automática.
- **Open Finance** (Pluggy, Belvo), que é pago: só quando houver clientes pagando, e com aprovação do dono.
- **Separar o saldo do banco** (ver conversa de 04/12/2026): o Pix das vendas de hoje cai na hora e "infla" o saldo durante o dia.
  - Mostrar o saldo em partes: como começou o dia, entradas de hoje, saídas de hoje, comprometido, livre.
- **Cartões: separar débito, crédito, crédito pré-pago, voucher e Pix** para prever certo o que cai no banco.
  - O crédito pré-pago ("cartão de carregar") passa como crédito mas cai em D+1.
  - O caixa do dono fecha débito e crédito juntos como "débito", então não dá para separar pelo caixa hoje.
  - Opção A, **importar o relatório das maquininhas** (Cielo, Rede…): o site lê cada venda e pega:
    - a modalidade (débito, crédito ou pré-pago);
    - a bandeira;
    - a data prevista de pagamento;
    - a taxa e o **valor líquido**.
    É o mais preciso. **Conciliar sempre pelo líquido**, porque o banco recebe já descontada a taxa.
  - Opção B, **fechar o caixa separado por forma**: débito, crédito, crédito pré-pago, voucher, Pix, dinheiro.
  - Opção C, a regra atual: débito em D+1, crédito em D+30.
  - O site usa a melhor fonte que tiver: relatório da maquininha > fechamento separado > regra atual.
  - Depois: integração direta com as credenciadoras (APIs/EDI), que costuma exigir contrato.
  - O banco às vezes junta vários pagamentos num depósito só (por bandeira ou por lote): conciliar pela soma do dia.

## 4. Outros pendentes

- Escolher o logo (3 opções em https://claude.ai/artifact/AwaEziRVe6cBVAPyPQfNGk), aplicar no cabeçalho e fazer o ícone do app (PWA).
- Rodar a migração `0007_funcionarios_datas.sql` no Supabase (dono, no computador).
- Tela "Conectar planilhas" (link das planilhas por loja, sem mexer no código na virada do mês).
- Abas Vendas por Hora e Clientes por Dia.
- **Holerites** (Funcionários): lançar o holerite do mês de cada pessoa, com horas extras, DSR e domingos (VR). A tela inicial de Funcionários mostra só salário bruto, benefício (cesta R$ 80) e custo fixo; o custo real do mês vem dos holerites.

## 5. Para vender no futuro

- Planos pagos (Vercel Pro e Supabase Pro). Sempre com a confirmação do dono antes.
- Termos de uso e política de privacidade (LGPD).
- Cobrança da mensalidade (Asaas ou Mercado Pago) e taxa de implantação.
- "Modo planilha" (igual ao do dono) e "modo direto" (lançar e importar no site).
- Começar por mercados que usam o maqextreme.
- O uso do site pelos clientes não gasta o plano do Claude. Assist FH com IA de verdade seria uma chave de API à parte, paga por uso.

## 6. Cadastro da loja (implantação de cliente — e da loja do dono primeiro)

Tela **Configurações da loja**, preenchida na implantação e editável depois (só dono/gerente). Objetivo: números claros e corretos no site.

- **Banco:**
  - banco, agência e conta;
  - **cesta bancária** (tarifa mensal);
  - custo por boleto pago ou emitido, por TED e por Pix, se houver.
- **Maquininhas:** cada uma (Cielo, Rede, Stone…) com:
  - taxa e prazo de **débito**;
  - taxa e prazo de **crédito à vista**;
  - taxa e prazo de **crédito parcelado**;
  - taxa e prazo de **pré-pago**;
  - taxa e prazo de **voucher/VA**;
  - taxa e prazo de **Pix**;
  - aluguel da máquina;
  - se tem antecipação automática.
- **Sistema de caixa** usado (maqextreme ou outro) e **como sai a venda**: relatório, integração ou tela.
- **Formas de pagamento** que a loja aceita, e se o caixa fecha separado por forma.
- **Impostos:** regime (Simples Nacional, faixa/alíquota) para a DRE.
- **Metas:** CMV (padrão 70%), reserva do teto (padrão 5%) e meta de margem.
- **Custos fixos** principais: aluguel, energia, água, internet, contador, sistema.

Usos no site:
- calcular o **valor líquido** previsto de cada venda;
- **avisar quando a maquininha cobrar taxa maior que a combinada**;
- mostrar no mês quanto foi de taxa, tarifa bancária e aluguel de máquina (e levar para a DRE).
Hoje várias dessas regras estão fixas no código (D+1, D+30, 70%, 65%); passam a vir dessa tela.

## 7. Ideias para deixar o site mais produtivo (05/12/2026, para conversar)

- **Compras › "Pode comprar":** a conta da aba Fluxo Semanal (planilha Teto de Gasto) feita pelo site:
  - quanto ainda cabe em variáveis na semana;
  - "se pedir hoje, o boleto vence dia X e cabe até R$ Y".
- **Tela "Hoje" no Painel:**
  - um resumo de 1 minuto: o que pagar, o que vence amanhã e o que falta lançar (fechamento, notas);
  - quanto ainda pode comprar e os prazos dos funcionários.
- **Mesmo ajuste do Fechamento diário** nas telas que ainda escondem colunas no celular (Curva ABC, Conciliação, Previsão de saldo).
- **Atalhos rápidos (botão +)** em qualquer tela: lançar fechamento, nota de compra, boleto e holerite.
- **Aviso no celular** (notificação) de boleto vencendo hoje e de compra que passou do roteiro.
- **Logo:** escolher entre S.E e S-E e o símbolo, com a frase "Gestão e Controle do seu Negócio".
