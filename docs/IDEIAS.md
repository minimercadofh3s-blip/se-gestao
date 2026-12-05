# Ideias para debater depois

Lista de ideias do dono para o SE Gestão. **Nada aqui está decidido**: cada uma é discutida antes de virar etapa.

## Compras

### 1. Compra de oportunidade (promoção de um item)
O vendedor manda uma promoção (foto, PDF, WhatsApp). O site diz se **é promoção de verdade**:
- compara com o **histórico de preço** do item (notas fiscais/XML já guardados): "a caneta a R$ 0,99 não é promoção, foi esse preço em 11 das 12 compras do ano";
- se for: quanto você vende, quanto tem em estoque, **quanto comprar**, se **cabe na capacidade de pagamento** da semana do vencimento e quanto ganha a mais.
- Leitura da tabela do vendedor sem IA paga: o Claude do dono lê a foto e grava numa planilha; o site analisa. Nomes diferentes do cadastro ("REFRI COCA 2LT" = "COCA-COLA 2L") são ligados uma vez e o site lembra.

### 2. Análise da sugestão de pedido do fornecedor
O vendedor faz a **sugestão de pedido** (muitas vezes sem o dono estar na loja). O dono manda a sugestão para o site, que confere **item por item** e responde "vale a pena / não vale / por quê":
- **preço** contra o histórico de compra (está bom ou caro?);
- **estoque**: o item já tem estoque? quantos dias dura? o pedido é maior que a venda do período?
- **boletos**: em que datas vão vencer e se cabem na **capacidade de pagamento** daquelas semanas;
- **provisionado de compra**: quanto ainda cabe no teto da semana / CMV do mês;
- resultado: pedido sugerido ajustado (cortar o que não precisa, aumentar o que vai faltar).
- Por que importa: mercado menos estruturado aceita o pedido do vendedor sem ver nada disso.
- Depende de: histórico de preço (XML das notas), venda por produto e estoque (maqextreme).

### 3. Estoque e reposição automática
Zerado, negativo (vai para o inventário), "vai acabar em X dias", "parou de vender" (provável falta na gôndola), sugestão de compra por fornecedor. Depende da leitura do estoque no maqextreme (pergunta feita ao Claude da loja).

## Venda e contexto
- **Clima como aviso, não como painel:** "semana que vem vai esfriar: reforce pão e leite", aprendido com a venda da própria loja.
- **Avaliar promoções da loja:** a oferta trouxe venda a mais ou só baixou a margem?
- **Comparar com lojas parecidas** (quando houver mais mercados no sistema, sem identificar ninguém).

## Dinheiro
- **Conferir taxas das maquininhas:** a operadora pagou certo e no dia certo?
- **Quebras e perdas:** vencidos, avarias, consumo interno.
- **Modo virada:** quando os números ficam negativos por um tempo, a história, um plano de 3 ações e o acompanhamento semana a semana.
