import "server-only";
// Lê as fotos (ou PDFs) do fechamento de caixa com o Claude e devolve os valores de cada coluna do Fluxo,
// já com o comentário de onde veio cada número — o mesmo jeito que o Claude preenchia a planilha à mão.
// A chave da Anthropic fica só na variável de ambiente ANTHROPIC_API_KEY (nunca no código).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

export class FaltaChaveAnthropic extends Error {}

const Campo = z.object({
  valor: z.number().nullable().describe("Valor em reais (número, ex.: 1234.56). null se nenhum documento mostra."),
  nota: z.string().describe("Comentário curto de onde veio o valor, no estilo das notas da planilha. Vazio se valor é null."),
  duvida: z.boolean().describe("true se o número estava difícil de ler, cortado, ou se você precisou supor algo."),
});

const Leitura = z.object({
  data: z.string().nullable().describe("Dia da venda no formato aaaa-mm-dd (do relatório de sessão ou da Cielo). null se não aparece."),
  documentos: z.array(z.object({
    tipo: z.enum(["sessao", "cielo", "pix", "laranjinha", "outro"]),
    resumo: z.string().describe("Uma linha: o que é o documento, horário e nº de vendas."),
  })),
  venda: Campo.describe("VENDA DO SISTEMA: total do Relatório Completo de Sessão."),
  dinheiro: Campo.describe("DINHEIRO CONTADO, só se aparecer escrito numa foto (papel do fechamento). Senão null: o gestor informa."),
  debito: Campo.describe("DÉBITO: cartões de débito das máquinas (Cielo + débito da Laranjinha), SEM vale/voucher."),
  credito: Campo.describe("CRÉDITO: cartões de crédito das máquinas, SEM vale/voucher."),
  alimentacao: Campo.describe("ALIMENTAÇÃO: todos os vales (refeição, alimentação, voucher: Pluxee, Ticket, VR, Alelo, Benefícios) da Cielo e da Laranjinha."),
  convenio: Campo.describe("CONVÊNIO: o que o relatório de sessão mostra como convênio."),
  pix: Campo.describe("PIX: total do relatório Pix da Cielo."),
  sistema: z.object({
    dinheiro: z.number().nullable().describe("Dinheiro registrado no relatório de sessão."),
    cartoesPix: z.number().nullable().describe("Soma do que o sistema registrou em débito + crédito + Pix (sem convênio, sem dinheiro)."),
    suprimento: z.number().nullable().describe("Suprimento (dinheiro colocado no caixa, não é venda). null se não houver."),
    resumo: z.string().describe("Linha como: 'Dinheiro 898,75 | Débito 3.304,53 | Convênio 318,61 | Pix 91,92'."),
  }),
  maquinas: z.number().nullable().describe("Total das máquinas: Cielo (cartões + voucher) + Pix Cielo + Laranjinha."),
  sangrias: z.array(z.object({
    valor: z.number(),
    descricao: z.string().describe("SEQ, hora, operador e o que está escrito (ex.: 'Torta, SEQ 002, 14:14, Anderson')."),
    tipo: z.enum(["compra", "conta_variavel", "a_receber", "duvida"]).describe(
      "compra = mercadoria para revender (torta, pão, doce, bolo, frios); conta_variavel = despesa da loja (gás, água, retirada de pessoa, frete); a_receber = cliente que vai pagar depois ou venda não recebida; duvida = não dá para saber."),
  })),
  avisos: z.array(z.string()).describe("Coisas para o gestor conferir: documento faltando, foto ruim, 'Falta' da fita que não é falta real, Pix lançado como débito no sistema, cancelamentos, etc."),
});
export type LeituraFechamento = z.infer<typeof Leitura>;

const INSTRUCOES = `Você ajuda o gestor de um minimercado a fazer o fechamento de caixa do dia, lendo fotos ou PDFs dos relatórios.
Os documentos costumam ser:
1. Relatório Completo de Sessão do sistema de caixa (maqextreme): venda total, nº de vendas, horário, e o total por forma (dinheiro, débito, crédito, convênio, Pix), sangrias (SEQ, hora, operador, identificação), suprimentos e pagamentos cancelados. O "Falta"/"Diferença" impresso na fita normalmente NÃO é falta real (no fechamento do sistema só o convênio é digitado): avise isso.
2. Relatório da máquina Cielo: débito e crédito por bandeira (Elo, Visa, Master, Amex, Pré-pago) e vales/voucher (Pluxee, Ticket, VR, Benefícios Elo/Master/Vis).
3. Relatório Pix da Cielo: total e nº de pagamentos.
4. Máquina Laranjinha/Itaú (SN368897): geralmente Alelo e outros vales, às vezes débito.

Regras:
- Leia só o que está nos documentos. Nunca invente número. Se faltar um documento, deixe o campo null e avise.
- Vale/voucher nunca entra em débito ou crédito: vai em alimentação.
- As notas seguem este estilo (exemplos reais):
  "Débito 19/11 – máquina Cielo (relatório 19h07, 107 vendas)\\nElo 239,86 | Visa 648,84 | Master 397,04 | Pré-pago Visa 227,58"
  "Alimentação 19/11 (total R$ 179,57):\\n- R$ 51,60 – alimentação na Cielo (Pluxee 25,36; Ticket 26,24)\\n- R$ 5,99 – Alelo na Laranjinha (1 venda)"
  "Pix 19/11 – relatório Pix Cielo (19h08, 33 pagamentos). O sistema registrou só R$ 91,92 em Pix: o resto foi lançado no caixa como débito."
  "Venda do sistema 19/11 – Relatório Completo de Sessão (07:02 às 19:15, 277 vendas): R$ 4.613,81"
  "Convênio 19/11 – 16 vendas, conforme fechamento do caixa."
- Valores nas notas no formato brasileiro (1.234,56), datas dd/mm.
- Se a data dos relatórios não bate entre si (ex.: Laranjinha de outro dia), avise.`;

export type Arquivo = { tipo: string; base64: string };

/** Manda os arquivos para o Claude e devolve a leitura. Lança FaltaChaveAnthropic se a chave não foi configurada. */
export async function lerFechamento(arquivos: Arquivo[], dicaData: string): Promise<LeituraFechamento> {
  if (!process.env.ANTHROPIC_API_KEY) throw new FaltaChaveAnthropic("Falta configurar a chave da Anthropic (ANTHROPIC_API_KEY) na Vercel.");
  const client = new Anthropic();
  const conteudo: Anthropic.Beta.BetaContentBlockParam[] = arquivos.map((a) =>
    a.tipo === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 } }
      : { type: "image", source: { type: "base64", media_type: a.tipo as "image/jpeg" | "image/png" | "image/webp", data: a.base64 } },
  );
  conteudo.push({ type: "text", text: `Leia estes documentos do fechamento de caixa. Se a data não aparecer, o gestor acha que é ${dicaData}.` });

  const r = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: INSTRUCOES,
    messages: [{ role: "user", content: conteudo }],
    output_config: { format: betaZodOutputFormat(Leitura) },
  });
  if (r.stop_reason === "refusal") throw new Error("O Claude não quis ler esses arquivos. Confira se são os relatórios do caixa.");
  if (!r.parsed_output) throw new Error("Não consegui entender a leitura. Tente de novo com fotos mais nítidas.");
  return r.parsed_output;
}
