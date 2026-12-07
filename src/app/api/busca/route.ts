// Busca geral (lupa do cabeçalho): procura em boletos, extrato do banco, notas fiscais e nas telas do site.
// Só lê, e só os dados da loja de quem está logado (as regras do Supabase garantem isso).
import { NextResponse, type NextRequest } from "next/server";
import { lojaAtual } from "@/lib/dados";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";

export type Achado = { grupo: string; titulo: string; detalhe: string; href: string };

/** "1.234,56", "1234.56", "R$ 150" → número; texto comum → null. */
function valorDe(q: string): number | null {
  const s = q.replace(/r\$\s*/i, "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(s)) return null;
  const n = Number(/,/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) && n > 0 ? n : null;
}
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const dmAno = (iso: string) => ddmm(iso) + "/" + iso.slice(0, 4);

export async function GET(request: NextRequest) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return NextResponse.json({ achados: [] }, { status: 401 });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ achados: [] });
  const lojaId = sessao.loja.id;
  const supabase = await supabaseServidor();
  const v = valorDe(q);
  const termo = '"%' + q.replace(/[%_,()"\\]/g, " ").trim() + '%"';
  const perto = (col: string) => `and(${col}.gte.${(Math.abs(v!) - 0.01).toFixed(2)},${col}.lte.${(Math.abs(v!) + 0.01).toFixed(2)})`;

  const [bol, ext, nf] = await Promise.all([
    supabase.from("boletos").select("id, vencimento, fornecedor, documento, valor, pago").eq("loja_id", lojaId)
      .or(v != null ? `${perto("valor")},fornecedor.ilike.${termo}` : `fornecedor.ilike.${termo},documento.ilike.${termo}`)
      .order("vencimento", { ascending: false }).limit(8),
    supabase.from("extrato_lancamentos").select("data, valor, descricao").eq("loja_id", lojaId)
      .or(v != null ? `${perto("valor")},and(valor.gte.${(-Math.abs(v) - 0.01).toFixed(2)},valor.lte.${(-Math.abs(v) + 0.01).toFixed(2)})` : `descricao.ilike.${termo}`)
      .order("data", { ascending: false }).limit(6),
    supabase.from("notas_fiscais").select("numero, emissao, emitente, fantasia, valor").eq("loja_id", lojaId)
      .or(v != null ? perto("valor") : `emitente.ilike.${termo},fantasia.ilike.${termo},numero.ilike.${termo}`)
      .order("emissao", { ascending: false }).limit(6),
  ]);

  const achados: Achado[] = [];
  const qs = semAcento(q);
  for (const [href, nome, onde] of TELAS) if (semAcento(nome + " " + onde).includes(qs)) achados.push({ grupo: "Telas", titulo: nome, detalhe: onde, href });
  for (const b of bol.data ?? []) achados.push({
    grupo: "Boletos", titulo: b.fornecedor, detalhe: `${brl(b.valor)} · vence ${dmAno(b.vencimento)} · ${b.pago ? "pago" : "em aberto"}${b.documento ? " · " + b.documento : ""}`,
    href: `/boletos?mes=${b.vencimento.slice(0, 7)}&busca=${encodeURIComponent(v != null ? b.fornecedor : q)}`,
  });
  for (const e of ext.data ?? []) achados.push({
    grupo: "Extrato do Itaú", titulo: e.descricao || "Lançamento", detalhe: `${brl(e.valor)} · ${dmAno(e.data)}`, href: `/banco/conciliacao?mes=${e.data.slice(0, 7)}&semana=mes`,
  });
  for (const n of nf.data ?? []) achados.push({
    grupo: "Notas fiscais", titulo: n.fantasia || n.emitente, detalhe: `NF ${n.numero} · ${brl(n.valor)}${n.emissao ? " · " + dmAno(String(n.emissao).slice(0, 10)) : ""}`, href: "/compras/notas",
  });
  return NextResponse.json({ achados: achados.slice(0, 30) });
}

/** Telas do site, para achar pelo nome ("férias", "conciliação", "13"). */
const TELAS: [string, string, string][] = [
  ["/", "Painel", "início, venda de hoje, metas"],
  ["/cria-fluxo", "Cria Fluxo · Meta semanal", "fluxo, semana"], ["/cria-fluxo/mensal", "Cria Fluxo · Plano do mês", "mensal"], ["/cria-fluxo/dcc", "Cria Fluxo · DCC", "demonstração do caixa"], ["/cria-fluxo/parametros", "Cria Fluxo · Parâmetros", "configuração"],
  ["/checklist", "Checklist", "tarefas do dia"],
  ["/banco", "Banco · Visão geral", "saldo itaú"], ["/banco/conciliacao", "Banco · Conciliação", "extrato ofx"], ["/banco/recebimentos", "Banco · Recebimentos", "cartão débito crédito pix"], ["/banco/caixa", "Banco · Caixa da loja", "dinheiro sangria"],
  ["/boletos", "Boletos", "contas a pagar"],
  ["/compras", "Compras · Semana", "compras"], ["/compras/notas", "Compras · Notas fiscais", "nfe xml"], ["/compras/fornecedores", "Compras · Fornecedores", "fornecedor"], ["/compras/roteiro", "Compras · Roteiro", "roteiro"], ["/compras/teto", "Compras · Teto e provisão", "teto cmv"],
  ["/vendas", "Vendas · Fluxo do mês", "faturamento"], ["/vendas/comparativo", "Vendas · Comparativo semanal", "comparativo"], ["/vendas/fechamentos", "Vendas · Fechamentos", "fechamento caixa"], ["/vendas/metas", "Vendas · Metas", "meta ticket clientes"],
  ["/margem", "Margem diária", "margem"], ["/margem/alertas", "Margem · Alertas de produto", "produto preço"], ["/margem/abc", "Margem · Curva ABC", "abc"],
  ["/estoque", "Estoque parado", "estoque"], ["/estoque/inventario", "Estoque · Inventário rotativo", "contagem"],
  ["/funcionarios", "Funcionários · Equipe e custo", "equipe"], ["/funcionarios/folha", "Funcionários · Folha do mês", "salário folha"], ["/funcionarios/decimo", "Funcionários · 13º salário", "13 décimo"], ["/funcionarios/prazos", "Funcionários · Prazos", "prazos"], ["/funcionarios/historico", "Funcionários · Histórico", "histórico"], ["/funcionarios/ferias", "Funcionários · Férias", "férias"], ["/funcionarios/rescisao", "Funcionários · Rescisão e provisão", "rescisão"],
  ["/dre", "DRE", "resultado lucro ebitda"], ["/dre/fixos", "DRE · Custos fixos", "fixos"], ["/dre/custos-mes", "DRE · Custos por mês", "custos"],
  ["/pessoal", "Pessoal", "gastos pessoais"], ["/configuracoes", "Configurações", "aparência senha quadros do painel"],
];
