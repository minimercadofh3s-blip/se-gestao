// Compras › Semana: igual às abas "SEMANA" da planilha de Compras do mês.
// Em cima, o que foi comprado em cada dia (segunda a sábado); embaixo, o que vence em cada dia da semana seguinte.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Kpi } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { ddmm, hojeISO } from "@/lib/datas";
import { lojaAtual } from "@/lib/dados";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { mais, type SemanaCompras } from "@/lib/planilhas/lerSemana";
import { carregarNotas } from "@/lib/notas";
import { semanasComNotas } from "@/lib/semanaComNotas";
import { SemanaGrade } from "@/components/SemanaGrade";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { MARCA_CONCILIACAO } from "@/lib/extrato/marcas";
import { ehMercadoria } from "@/lib/categorias";


function escolher(semanas: SemanaCompras[], hoje: string, pedida?: string) {
  if (pedida) { const s = semanas.find((x) => x.segunda === pedida); if (s) return s; }
  return semanas.find((s) => s.segunda <= hoje && hoje <= mais(s.segunda, 6))
    ?? [...semanas].reverse().find((s) => s.segunda <= hoje) ?? semanas[0];
}

export default async function SemanaCompras({ searchParams }: PageProps<"/compras">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const sp = await searchParams;
  const hoje = hojeISO();
  const { semanas: daPlanilha, lidoEm, erro } = await semanasDeCompras(sessao.loja.id);
  // Notas fiscais marcadas como "Chegou" no site entram no dia em que chegaram (se ainda não estiverem na aba SEMANA)
  const { notas } = await carregarNotas(sessao.loja.id, mais(daPlanilha[0]?.segunda ?? hoje, -30)).catch(() => ({ notas: [] }));
  // Boletos lançados pelo site (da nota): valem no lugar das parcelas do XML, já com os ajustes do gestor
  const supabase = await supabaseServidor();
  const { data: bol } = await supabase.from("boletos").select("id, fornecedor, documento, vencimento, valor, pago")
    .eq("loja_id", sessao.loja.id).gte("vencimento", mais(daPlanilha[0]?.segunda ?? hoje, -30)).not("documento", "is", null).limit(3000);
  // Compras pagas no Pix reconhecidas na conciliação do banco (ex.: Ceasa)
  const { data: doBanco } = await supabase.from("boletos").select("fornecedor, vencimento, valor")
    .eq("loja_id", sessao.loja.id).gte("vencimento", mais(daPlanilha[0]?.segunda ?? hoje, -30)).ilike("observacao", "%" + MARCA_CONCILIACAO + "%").limit(1000);
  // Compras de mercadoria lançadas à mão em Boletos (ex.: Ceasa pago em dinheiro): no dia em que foram lançadas.
  // Fora: as que vieram da planilha, as das notas fiscais (já entram acima) e as da conciliação (doBanco).
  const desde = mais(daPlanilha[0]?.segunda ?? hoje, -30);
  const SANGRIA_FECH = "Pago com sangria do fechamento";
  const { data: lancadas } = await supabase.from("boletos").select("id, fornecedor, documento, vencimento, valor, forma, observacao, categoria, origem, criado_em, pago")
    .eq("loja_id", sessao.loja.id).gte("criado_em", desde + "T03:00:00Z").limit(2000);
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
  if (!semanas.length) {
    return <div className="card"><div className="soon"><h3>Semana de compras indisponível</h3><p>{erro ?? "Não achei abas SEMANA nas planilhas de Compras."}</p></div></div>;
  }
  const s = escolher(semanas, hoje, typeof sp.semana === "string" ? sp.semana : undefined);
  const i = semanas.indexOf(s);
  const ant = semanas[i - 1], prox = semanas[i + 1];
  const todas = s.dias.flatMap((d) => d.compras);
  const total = soma(todas.map((c) => c.valor));
  const aVista = soma(todas.filter((c) => c.aVista).map((c) => c.valor));
  const vence = soma(s.vence.flatMap((d) => d.itens.map((x) => x.valor)));
  const fimSemana = mais(s.segunda, 5);

  return (
    <div className="grid">
      <div className="card c12" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "12px 16px" }}>
        {ant ? <Link className="btn-sec" href={"/compras?semana=" + ant.segunda} scroll={false}>‹ Anterior</Link> : <span className="btn-sec" style={{ opacity: 0.4 }}>‹ Anterior</span>}
        <div style={{ flex: 1, minWidth: 160, textAlign: "center" }}>
          <b style={{ fontSize: 16 }}>Semana de {ddmm(s.segunda)} a {ddmm(fimSemana)}</b>
          <div className="sub2">{s.aba === "Notas do site" ? "Ainda sem aba SEMANA na planilha: só as notas que chegaram pelo site" : s.aba + " da planilha de Compras"}</div>
        </div>
        {prox ? <Link className="btn-sec" href={"/compras?semana=" + prox.segunda} scroll={false}>Próxima ›</Link> : <span className="btn-sec" style={{ opacity: 0.4 }}>Próxima ›</span>}
      </div>

      <Kpi icone="cart" rotulo="Comprado na semana" valor={brl(total)} detalhe={todas.length + (todas.length === 1 ? " compra" : " compras")} />
      <Kpi icone="card" rotulo="A prazo (boleto)" valor={brl(total - aVista)} detalhe="Vai vencer nas próximas semanas" />
      <Kpi icone="cash" rotulo="À vista" valor={brl(aVista)} detalhe="Dinheiro, Pix, sangria e cartão" />
      <Kpi icone="cal" rotulo="Vence na semana seguinte" valor={brl(vence)} detalhe={"de " + ddmm(mais(s.segunda, 7)) + " a " + ddmm(mais(s.segunda, 12))} cor="y" />

      <SemanaGrade s={s} hoje={hoje} total={total} vence={vence} />

      <div className="card c12"><AtualizarPlanilha titulo="Planilhas de Compras" ultima={lidoEm} erro={erro ?? null} /></div>
      <p className="sub2 c12" style={{ margin: 0 }}>A aba SEMANA é lida de novo a cada 5 minutos; com o botão acima, na hora (e Boletos junto). As compras com a etiqueta “pelo site” são notas fiscais marcadas como Chegou em Compras › Notas fiscais.</p>
    </div>
  );
}
