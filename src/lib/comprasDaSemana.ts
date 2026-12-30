// Compras de cada semana: abas SEMANA da planilha + notas que chegaram pelo site + compras lançadas à mão em Boletos.
// Usado na tela Compras › Semana e no PDF das compras.
import { hojeISO } from "@/lib/datas";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { mais } from "@/lib/planilhas/lerSemana";
import { carregarNotas } from "@/lib/notas";
import { semanasComNotas } from "@/lib/semanaComNotas";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { MARCA_CONCILIACAO } from "@/lib/extrato/marcas";
import { ehMercadoria } from "@/lib/categorias";

export async function carregarSemanasDeCompras(lojaId: string) {
  const hoje = hojeISO();
  const { semanas: daPlanilha, lidoEm, erro } = await semanasDeCompras(lojaId);
  // Notas fiscais marcadas como "Chegou" no site entram no dia em que chegaram (se ainda não estiverem na aba SEMANA)
  const { notas } = await carregarNotas(lojaId, mais(daPlanilha[0]?.segunda ?? hoje, -30)).catch(() => ({ notas: [] }));
  // Boletos lançados pelo site (da nota): valem no lugar das parcelas do XML, já com os ajustes do gestor
  const supabase = await supabaseServidor();
  const { data: bol } = await supabase.from("boletos").select("id, fornecedor, documento, vencimento, valor, pago")
    .eq("loja_id", lojaId).gte("vencimento", mais(daPlanilha[0]?.segunda ?? hoje, -30)).not("documento", "is", null).limit(3000);
  // Compras pagas no Pix reconhecidas na conciliação do banco (ex.: Ceasa)
  const { data: doBanco } = await supabase.from("boletos").select("fornecedor, vencimento, valor")
    .eq("loja_id", lojaId).gte("vencimento", mais(daPlanilha[0]?.segunda ?? hoje, -30)).ilike("observacao", "%" + MARCA_CONCILIACAO + "%").limit(1000);
  // Compras de mercadoria lançadas à mão em Boletos (ex.: Ceasa pago em dinheiro): no dia em que foram lançadas.
  // Fora: as que vieram da planilha, as das notas fiscais (já entram acima) e as da conciliação (doBanco).
  const desde = mais(daPlanilha[0]?.segunda ?? hoje, -30);
  const SANGRIA_FECH = "Pago com sangria do fechamento";
  const { data: lancadas } = await supabase.from("boletos").select("id, fornecedor, documento, vencimento, valor, forma, observacao, categoria, origem, criado_em, pago")
    .eq("loja_id", lojaId).gte("criado_em", desde + "T03:00:00Z").limit(2000);
  const numerosNotas = new Set(notas.map((n) => n.numero));
  const doSite = ((lancadas ?? []) as { id: string; fornecedor: string; documento: string | null; vencimento: string; valor: number; forma: string; observacao: string | null; categoria: string | null; origem: string; criado_em: string; pago: boolean }[])
    .filter((b) => {
      const obs = b.observacao ?? "";
      // Compra paga com sangria no fechamento: entra sempre (mesmo se veio da planilha), no dia da compra.
      if (ehMercadoria(b.categoria) && obs.includes(SANGRIA_FECH)) return true;
      return ehMercadoria(b.categoria) && (b.origem === "site" || obs.includes("(SE Gestão)"))
        && !obs.includes(MARCA_CONCILIACAO) && !/NF-e|lançada pelo|acrescentada no site/.test(obs) && !numerosNotas.has(String(b.documento ?? ""));
    })
    .map((b) => {
      const doc = String(b.documento ?? "").trim();
      // Pago na hora (sangria, dinheiro, Pix): o dia da compra é o do pagamento; os outros: o dia do lançamento (dá para mudar na grade).
      const pagoNaHora = b.pago && b.forma !== "Boleto" && /^\d{4}-\d{2}-\d{2}$/.test(String(b.vencimento));
      return { fornecedor: String(b.fornecedor) + (doc && !/^\d/.test(doc) ? ` · ${doc}` : ""), valor: Number(b.valor),
        data: pagoNaHora ? String(b.vencimento) : new Date(Date.parse(b.criado_em) - 3 * 3600_000).toISOString().slice(0, 10),
        site: { forma: String(b.forma), vencimento: String(b.vencimento), id: pagoNaHora ? undefined : String(b.id) } };
    });
  const semanas = semanasComNotas(daPlanilha, notas, (bol ?? []).map((b) => ({ id: String(b.id), fornecedor: String(b.fornecedor), documento: String(b.documento ?? ""), vencimento: String(b.vencimento), valor: Number(b.valor), pago: Boolean(b.pago) })),
    [...(doBanco ?? []).map((b) => ({ fornecedor: String(b.fornecedor), valor: Number(b.valor), data: String(b.vencimento) })), ...doSite]);
  return { semanas, lidoEm, erro };
}
