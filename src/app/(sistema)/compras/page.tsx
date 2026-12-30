// Compras › Semana: igual às abas "SEMANA" da planilha de Compras do mês.
// Em cima, o que foi comprado em cada dia (segunda a sábado); embaixo, o que vence em cada dia da semana seguinte.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Kpi } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { ddmm, hojeISO } from "@/lib/datas";
import { lojaAtual } from "@/lib/dados";
import { mais, type SemanaCompras } from "@/lib/planilhas/lerSemana";
import { carregarSemanasDeCompras } from "@/lib/comprasDaSemana";
import { SemanaGrade } from "@/components/SemanaGrade";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";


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
  const { semanas, lidoEm, erro } = await carregarSemanasDeCompras(sessao.loja.id);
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
        <Link className="btn-sec" href={`/compras/pdf?de=${s.segunda}&ate=${mais(s.segunda, 6)}`} style={{ textDecoration: "none" }}>PDF das compras</Link>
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
