// Assist FH: recebe a conversa, junta os dados reais da loja e pergunta à IA da Anthropic.
// A chave (ANTHROPIC_API_KEY) fica só no servidor, em variável de ambiente; o navegador nunca a vê.
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { boletosDaLoja, lojaAtual, resumoDoDia } from "@/lib/dados";
import { ddmmaaaa, hojeISO, somarDias } from "@/lib/datas";
import { brl } from "@/lib/formato";

export const maxDuration = 60;

type Msg = { de: "u" | "a"; texto: string };

const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const diaSemana = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];

const REGRAS = `Você é a Assist FH, assistente do SE Gestão, sistema de gestão de um minimercado.
Responda em português do Brasil, de forma curta e direta, para o dono da loja, que não é da área financeira.

Regras:
- Use só os dados da loja enviados abaixo. Nunca invente números, fornecedores ou datas.
- Se a pergunta for sobre algo que não está nos dados (vendas, margem, estoque, funcionários, compras, DRE, gastos pessoais), diga que esse módulo ainda não está ligado ao banco de dados e que, por enquanto, você só enxerga boletos e o saldo do banco.
- Valores no formato R$ 1.234,56 e datas no formato dd/mm/aaaa (ou dd/mm quando o ano for óbvio).
- Ao somar valores, confira a conta. Quando listar boletos, diga o fornecedor e o valor.
- Boleto que vence em fim de semana ou feriado é pago no próximo dia útil: use a coluna "pagar em" para dizer o que vence em cada dia.
- Escreva em texto simples, sem tabelas e sem markdown (nada de asteriscos ou #). Para listas, use uma linha por item começando com "- ".`;

async function dadosDaLoja(lojaId: string, nomeLoja: string) {
  const hoje = hojeISO();
  const [boletos, resumo] = await Promise.all([
    boletosDaLoja(lojaId, somarDias(hoje, -60), somarDias(hoje, 60)),
    resumoDoDia(lojaId),
  ]);
  const linhas = boletos.map((b) =>
    [ddmmaaaa(b.pagarEm), ddmmaaaa(b.vencimento), b.fornecedor, b.documento || "-", brl(b.valor), b.forma, b.status, b.observacao || "-"].join(" | "),
  );
  const saldo = resumo.saldo ? `${brl(resumo.saldo.saldo)} (informado para ${ddmmaaaa(resumo.saldo.data)})` : "não informado";
  const pend = resumo.pendencias.map((p) => `- ${p.titulo}: ${p.texto} (${p.valor})`).join("\n") || "- nenhuma";
  return `Loja: ${nomeLoja}
Hoje: ${diaSemana(hoje)}, ${ddmmaaaa(hoje)}
Saldo do banco (Itaú): ${saldo}

Pendências do Painel:
${pend}

Boletos com pagamento de ${ddmmaaaa(somarDias(hoje, -60))} a ${ddmmaaaa(somarDias(hoje, 60))} (${boletos.length} no total).
Colunas: pagar em | vencimento | fornecedor | documento | valor | forma | status | observação
${linhas.join("\n") || "(nenhum boleto)"}`;
}

export async function POST(request: NextRequest) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return NextResponse.json({ erro: "Faça login novamente." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ resposta: "Ainda não fui ligada à inteligência artificial: falta colocar a chave da Anthropic nas configurações do site (Vercel)." });

  const corpo = (await request.json().catch(() => null)) as { mensagens?: Msg[] } | null;
  // Só as últimas 12 mensagens, cada uma com no máximo 2.000 letras: mantém o custo baixo.
  const conversa = (corpo?.mensagens ?? [])
    .filter((m) => (m.de === "u" || m.de === "a") && typeof m.texto === "string" && m.texto.trim())
    .slice(-12)
    .map((m) => ({ role: m.de === "u" ? ("user" as const) : ("assistant" as const), content: m.texto.slice(0, 2000) }));
  while (conversa.length && conversa[0].role !== "user") conversa.shift();
  if (!conversa.length || conversa[conversa.length - 1].role !== "user")
    return NextResponse.json({ erro: "Escreva uma pergunta." }, { status: 400 });

  try {
    const cliente = new Anthropic();
    const resposta = await cliente.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: REGRAS + "\n\nDADOS DA LOJA\n" + (await dadosDaLoja(sessao.loja.id, sessao.loja.nome)),
      messages: conversa,
    });
    if (resposta.stop_reason === "refusal")
      return NextResponse.json({ resposta: "Não consigo responder essa pergunta. Tente perguntar de outro jeito." });
    const texto = resposta.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return NextResponse.json({ resposta: texto || "Não consegui montar uma resposta. Tente de novo." });
  } catch (e) {
    let msg = "A assistente está indisponível agora. Tente de novo em alguns minutos.";
    if (e instanceof Anthropic.AuthenticationError) msg = "A chave da Anthropic configurada no site não é válida. Confira a variável ANTHROPIC_API_KEY no Vercel.";
    else if (e instanceof Anthropic.RateLimitError) msg = "Muitas perguntas seguidas. Espere um minuto e tente de novo.";
    else if (e instanceof Anthropic.APIError && /credit|billing|balance/i.test(e.message)) msg = "Os créditos da conta da Anthropic acabaram. Coloque mais créditos no console da Anthropic.";
    console.error("Assist FH:", e);
    return NextResponse.json({ resposta: msg });
  }
}
