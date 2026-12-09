import "server-only";
// Leitura dos dados da loja no Supabase. As regras de acesso do banco garantem
// que cada usuário só recebe dados das lojas de que é membro.
import { cache } from "react";
import { supabaseServidor } from "./supabase/servidor";
import { ddmm, diaUtilAnterior, hojeISO, proximoDiaUtil, somarDias } from "./datas";
import { brl } from "./formato";
import { ehNaoPrevisto } from "./categorias";
import type { Fechamento } from "./fluxo";
import { nomeDo } from "./extrato/classificar";
import { casarComExtrato, type Casamento } from "./jurosAtraso";
import { robo } from "./contextoRobo";

export type Loja = { id: string; nome: string; razao_social: string | null; cnpj: string | null; papel: string };

/** Loja do usuário logado (a primeira, por enquanto) ou null se o acesso ainda não foi liberado. */
export async function lojaAtual(): Promise<{ email: string; loja: Loja | null } | null> {
  const r = robo.getStore(); // SE Gestão no WhatsApp: a loja configurada
  if (r) return { email: r.email, loja: r.loja };
  const supabase = await supabaseServidor();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return null;
  const { data } = await supabase
    .from("membros_loja")
    .select("papel, lojas(id, nome, razao_social, cnpj)")
    .eq("usuario_id", claims.sub)
    .limit(1)
    .maybeSingle();
  const l = data?.lojas as unknown as Omit<Loja, "papel"> | null | undefined;
  return { email: String(claims.email ?? ""), loja: l ? { ...l, papel: data!.papel } : null };
}

export type Boleto = {
  id: string;
  vencimento: string;
  pagarEm: string;
  fornecedor: string;
  documento: string;
  valor: number;
  forma: string;
  pago: boolean;
  observacao: string;
  /** Pago na hora, sem estar programado (Boletos: Pagamento não previsto). */
  naoPrevisto?: boolean;
  status: "Pago" | "Atrasado" | "Vence hoje" | "A vencer";
  /** Mercadoria (fornecedor) ou o grupo da despesa (Contas de consumo, Imóvel…). */
  categoria: string;
  /** Qual conta é (Energia elétrica, Aluguel…); vazio para mercadoria. */
  conta: string;
  /** Mês de consumo (aaaa-mm), quando informado. */
  competencia: string;
  /** Quantos arquivos (fatura, comprovante) estão anexados. */
  anexos: number;
  /** Pago segundo o extrato do Itaú ("BOLETO PAGO" de mesmo valor perto da data), mesmo sem baixa na planilha. */
  baixaExtrato?: string;
  /** Juros e multa por atraso, quando o extrato mostra o boleto pago com valor maior. */
  juros?: number;
  /** Dia e valor em que o boleto saiu de fato da conta (pelo extrato; ou o dia de pagamento anotado). */
  saiu?: { data: string; valor: number; extrato: boolean };
  /** Dia em que o boleto foi achado no DDA do banco (Boletos › conferir DDA). Vazio = ainda não achado. */
  dda?: string;
  /** Código de barras (44 números), para copiar a linha digitável e pagar pelo app do banco. */
  codigoBarras?: string;
};

/** Boletos da loja com a data de pagamento (próximo dia útil) e o status calculados. */
export async function boletosDaLoja(lojaId: string, de: string, ate: string): Promise<Boleto[]> {
  const supabase = await supabaseServidor();
  const consulta = (colunas: string) => supabase
    .from("boletos")
    .select(colunas)
    .eq("loja_id", lojaId)
    .gte("vencimento", somarDias(de, -40))
    .lte("vencimento", ate)
    .order("vencimento")
    .order("valor", { ascending: false });
  const COLUNAS = "id, vencimento, fornecedor, documento, valor, forma, pago, pago_em, observacao";
  let { data, error } = await consulta(COLUNAS + ", pagar_em, categoria, conta, competencia, dda_em, codigo_barras");
  // Antes da etapa 19 não há codigo_barras; antes da 18, nem dda_em: lê sem elas.
  if (error && /codigo_barras/.test(error.message)) ({ data, error } = await consulta(COLUNAS + ", pagar_em, categoria, conta, competencia, dda_em"));
  if (error && /dda_em/.test(error.message)) ({ data, error } = await consulta(COLUNAS + ", pagar_em, categoria, conta, competencia"));
  // Antes da etapa 14 não há categoria/conta/competência; antes da etapa 6, nem pagar_em: lê sem elas.
  if (error && /categoria|conta|competencia/.test(error.message)) ({ data, error } = await consulta(COLUNAS + ", pagar_em"));
  if (error && /pagar_em/.test(error.message)) ({ data, error } = await consulta(COLUNAS));
  if (error) throw new Error("Não foi possível ler os boletos: " + error.message);
  const hoje = hojeISO();
  type Linha = {
    id: string; vencimento: string; fornecedor: string; documento: string | null; valor: number; forma: string; pago: boolean; pago_em?: string | null; observacao: string | null;
    pagar_em?: string | null; categoria?: string | null; conta?: string | null; competencia?: string | null; dda_em?: string | null; codigo_barras?: string | null;
  };
  const linhas = (data ?? []) as unknown as Linha[];
  // Quantos anexos cada boleto tem (antes da etapa 14 a tabela não existe: zero).
  const anexos = new Map<string, number>();
  if (linhas.length) {
    const { data: an } = await supabase.from("anexos").select("boleto_id").eq("loja_id", lojaId).not("boleto_id", "is", null);
    for (const a of (an ?? []) as { boleto_id: string }[]) anexos.set(a.boleto_id, (anexos.get(a.boleto_id) ?? 0) + 1);
  }
  // Baixa automática pelo "BOLETO PAGO" do extrato: mesmo valor, ou pago com atraso com juros e multa (ver jurosAtraso.ts).
  // Os já pagos também são procurados no extrato (com o que sobrar), só para saber o dia em que saíram da conta.
  const baixa = new Map<string, Casamento>(), saida = new Map<string, Casamento>();
  const emAberto = linhas.filter((b) => !b.pago);
  if (linhas.length) {
    const { data: ext } = await supabase.from("extrato_lancamentos").select("chave, data, valor, descricao").eq("loja_id", lojaId)
      .lt("valor", 0).ilike("descricao", "%BOLETO%").gte("data", somarDias(de, -47)).lte("data", somarDias(ate, 60));
    const lanc = ((ext ?? []) as { chave: string; data: string; valor: number; descricao: string }[]).map((l) => ({ chave: l.chave, data: l.data, valor: -Number(l.valor), nome: nomeDo(l.descricao) }));
    const base = (l: Linha[]) => l.map((b) => ({ id: b.id, fornecedor: b.fornecedor, valor: Number(b.valor), vencimento: b.vencimento, pagarEm: b.pagar_em ?? proximoDiaUtil(b.vencimento) }));
    const usados = new Set<string>();
    // Primeiro os já pagos (pagamento confirmado): o "BOLETO PAGO" deles não pode dar baixa em outro boleto de mesmo valor
    // (ex.: parcela 2/2 igual à 1/2, uma semana depois, que pegava o pagamento da 1/2 e aparecia como paga).
    for (const [id, c] of casarComExtrato(base(linhas.filter((b) => b.pago)), lanc, usados)) saida.set(id, c);
    for (const [id, c] of casarComExtrato(base(emAberto), lanc, usados)) baixa.set(id, c);
  }
  return linhas
    .map((b) => {
      const pagarEm = b.pagar_em ?? proximoDiaUtil(b.vencimento);
      const cas = !b.pago ? baixa.get(b.id) : undefined;
      const pagoExtrato = cas?.data;
      const notaBaixa = cas ? `Baixa pelo extrato do Itaú em ${ddmm(cas.data)}` + (cas.juros > 0 ? ` · ${cas.dias} dias de atraso, pago ${brl(cas.pago)} (juros e multa ${brl(cas.juros)})` : "") : "";
      const pago = b.pago || !!pagoExtrato;
      const status: Boleto["status"] = pago ? "Pago" : pagarEm < hoje ? "Atrasado" : pagarEm === hoje ? "Vence hoje" : "A vencer";
      return {
        id: b.id, vencimento: b.vencimento, pagarEm, fornecedor: b.fornecedor, documento: b.documento ?? "",
        valor: Number(b.valor), forma: b.forma, pago, observacao: [b.observacao ?? "", notaBaixa].filter(Boolean).join(" · "), status,
        baixaExtrato: pagoExtrato, juros: cas?.juros || undefined,
        saiu: (() => { const c = cas ?? saida.get(b.id); return c ? { data: c.data, valor: c.pago, extrato: true } : b.pago && b.pago_em ? { data: b.pago_em, valor: Number(b.valor), extrato: false } : undefined; })(), naoPrevisto: ehNaoPrevisto(b.observacao),
        categoria: b.categoria || "Mercadoria", conta: b.conta ?? "", competencia: b.competencia ? b.competencia.slice(0, 7) : "", anexos: anexos.get(b.id) ?? 0,
        dda: b.dda_em ?? undefined, codigoBarras: b.codigo_barras ?? undefined,
      };
    })
    .filter((b) => b.pagarEm >= de && b.pagarEm <= ate)
    .sort((a, b) => (a.pagarEm === b.pagarEm ? b.valor - a.valor : a.pagarEm < b.pagarEm ? -1 : 1));
}

export type Saldo = { data: string; saldo: number };

/** Saldo do banco mais recente informado para a loja (ou null se ainda não há nenhum). */
export async function saldoAtual(lojaId: string): Promise<Saldo | null> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("saldos_banco")
    .select("data, saldo")
    .eq("loja_id", lojaId)
    .order("data", { ascending: false })
    .limit(1)
    .maybeSingle();
  // Se a tabela ainda não existe no banco, o Painel funciona sem saldo.
  if (error || !data) return null;
  return { data: data.data, saldo: Number(data.saldo) };
}

export type Pendencia = { gravidade: "bad" | "warn"; titulo: string; texto: string; valor: string; link: string };

export type ResumoDia = {
  hoje: string;
  saldo: Saldo | null;
  /** Boletos em aberto dos últimos 90 dias até 30 dias para frente. */
  abertos: Boleto[];
  pendencias: Pendencia[];
};

const somaValor = (l: Boleto[]) => l.reduce((s, b) => s + b.valor, 0);
const plural = (n: number, um: string, varios: string) => n + " " + (n === 1 ? um : varios);

/** Situação do dia: boletos em aberto, saldo e pendências. Calculado uma vez por página. */
export const resumoDoDia = cache(async (lojaId: string): Promise<ResumoDia> => {
  const hoje = hojeISO();
  const [boletos, saldo] = await Promise.all([
    boletosDaLoja(lojaId, somarDias(hoje, -90), somarDias(hoje, 30)),
    saldoAtual(lojaId),
  ]);
  const abertos = boletos.filter((b) => !b.pago);
  const atrasados = abertos.filter((b) => b.status === "Atrasado");
  const deHoje = abertos.filter((b) => b.status === "Vence hoje");
  const pendencias: Pendencia[] = [];

  if (atrasados.length) {
    const antigo = atrasados[0];
    pendencias.push({
      gravidade: "bad",
      titulo: plural(atrasados.length, "boleto atrasado", "boletos atrasados"),
      texto: `O mais antigo era para ${ddmm(antigo.pagarEm)}: ${antigo.fornecedor}. Se já foi pago, marque como pago em Boletos.`,
      valor: brl(somaValor(atrasados)),
      link: "/boletos",
    });
  }

  const ontemUtil = diaUtilAnterior(hoje);
  if (saldo && saldo.data >= ontemUtil && deHoje.length && saldo.saldo - somaValor(deHoje) < 0) {
    pendencias.push({
      gravidade: "bad",
      titulo: "Saldo do banco não cobre os boletos de hoje",
      texto: `Saldo em ${ddmm(saldo.data)}: ${brl(saldo.saldo)}. Boletos de hoje: ${brl(somaValor(deHoje))}.`,
      valor: brl(saldo.saldo - somaValor(deHoje)),
      link: "/boletos",
    });
  }

  if (!saldo) {
    pendencias.push({
      gravidade: "warn",
      titulo: "Informe o saldo do banco",
      texto: "Com o saldo, o Painel avisa quando os pagamentos do dia passam do que tem na conta.",
      valor: "informar",
      link: "/#saldo",
    });
  } else if (saldo.data < ontemUtil) {
    pendencias.push({
      gravidade: "warn",
      titulo: "Saldo do banco desatualizado",
      texto: `O último saldo informado é de ${ddmm(saldo.data)}. Atualize com o saldo de hoje.`,
      valor: "atualizar",
      link: "/#saldo",
    });
  }

  if (deHoje.length) {
    pendencias.push({
      gravidade: "warn",
      titulo: plural(deHoje.length, "boleto para pagar hoje", "boletos para pagar hoje"),
      texto: deHoje.slice(0, 3).map((b) => b.fornecedor).join(", ") + (deHoje.length > 3 ? " e outros." : "."),
      valor: brl(somaValor(deHoje)),
      link: "/boletos",
    });
  }

  return { hoje, saldo, abertos, pendencias };
});

/** Fechamentos de caixa da loja entre duas datas (inclusive). Sem a tabela (etapa 3), volta lista vazia. */
export async function fechamentosDaLoja(lojaId: string, de: string, ate: string): Promise<Fechamento[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("fechamentos")
    .select("data, dinheiro, debito, credito, alimentacao, convenio, pix, venda_sistema, sangria, observacao, compras, custo_fixo, conta_variavel")
    .eq("loja_id", lojaId)
    .gte("data", de)
    .lte("data", ate)
    .order("data");
  if (error) return [];
  return (data ?? []).map((f) => ({
    data: f.data, dinheiro: Number(f.dinheiro), debito: Number(f.debito), credito: Number(f.credito),
    alimentacao: Number(f.alimentacao), convenio: Number(f.convenio), pix: Number(f.pix),
    vendaSistema: Number(f.venda_sistema), sangria: Number(f.sangria), observacao: f.observacao ?? "",
    compras: Number(f.compras), custoFixo: Number(f.custo_fixo), contaVariavel: Number(f.conta_variavel),
  }));
}

/** Venda total de cada mês (aaaa-mm): soma dos fechamentos; se o mês não tem fechamento, usa a tabela vendas_mes. */
export async function vendaTotalDosMeses(lojaId: string, meses: string[]): Promise<number[]> {
  if (!meses.length) return [];
  const ordenados = [...meses].sort();
  const fim = ordenados[ordenados.length - 1];
  const ultimoDia = somarDias(somarDias(fim + "-01", 32).slice(0, 8) + "01", -1);
  const supabase = await supabaseServidor();
  const [fs, vm] = await Promise.all([
    fechamentosDaLoja(lojaId, ordenados[0] + "-01", ultimoDia),
    supabase.from("vendas_mes").select("mes, venda").eq("loja_id", lojaId).in("mes", meses.map((m) => m + "-01")),
  ]);
  return meses.map((m) => {
    const doMes = fs.filter((f) => f.data.startsWith(m));
    if (doMes.length) return doMes.reduce((s, f) => s + f.vendaSistema, 0);
    const linha = (vm.data ?? []).find((x) => String(x.mes).startsWith(m));
    return linha ? Number(linha.venda) : 0;
  });
}
