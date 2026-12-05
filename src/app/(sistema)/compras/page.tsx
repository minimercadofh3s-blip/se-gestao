// Compras › Semana: igual às abas "SEMANA" da planilha de Compras do mês.
// Em cima, o que foi comprado em cada dia (segunda a sábado); embaixo, o que vence em cada dia da semana seguinte.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { ddmm, hojeISO } from "@/lib/datas";
import { lojaAtual } from "@/lib/dados";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { mais, type SemanaCompras } from "@/lib/planilhas/lerSemana";
import { carregarNotas } from "@/lib/notas";
import { semanasComNotas } from "@/lib/semanaComNotas";
import { CompraDoSite } from "@/components/CompraDoSite";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { supabaseServidor } from "@/lib/supabase/servidor";

const DIA = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];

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
  const semanas = semanasComNotas(daPlanilha, notas, (bol ?? []).map((b) => ({ id: String(b.id), fornecedor: String(b.fornecedor), documento: String(b.documento ?? ""), vencimento: String(b.vencimento), valor: Number(b.valor), pago: Boolean(b.pago) })));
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
      <Kpi icone="card" rotulo="A prazo (boleto)" valor={brl(total - aVista)} detalhe="vai vencer nas próximas semanas" />
      <Kpi icone="cash" rotulo="À vista" valor={brl(aVista)} detalhe="dinheiro, Pix, sangria e cartão" />
      <Kpi icone="cal" rotulo="Vence na semana seguinte" valor={brl(vence)} detalhe={"de " + ddmm(mais(s.segunda, 7)) + " a " + ddmm(mais(s.segunda, 12))} cor="y" />

      <div className="card c12">
        <div className="ch"><h2>O que comprei na semana</h2><span className="sub2">por dia · total {brl(total)}</span></div>
        <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 12 }}>
          {s.dias.map((d, k) => {
            const t = soma(d.compras.map((c) => c.valor));
            return (
              <div key={d.data} style={{ border: d.data === hoje ? "2px solid var(--brand)" : "1px solid var(--line)", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "#fff7ed" }}>
                  <b>{DIA[k]} {ddmm(d.data)}{d.data === hoje ? " · hoje" : ""}</b>
                  <b style={{ color: "var(--brand2)" }}>{brl(t)}</b>
                </div>
                {d.compras.length === 0 && <div className="sub2" style={{ padding: "10px 12px" }}>Nenhuma compra</div>}
                {d.compras.map((c, j) => c.site ? <CompraDoSite key={c.site.chave} c={{ ...c, site: c.site }} /> : (
                  <div key={j} style={{ display: "flex", gap: 8, padding: "8px 12px", borderTop: "1px solid var(--line)" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, overflowWrap: "anywhere" }}>{c.fornecedor}</div>
                      <Pill tipo={c.aVista ? "p-mute" : "p-info"} style={{ marginTop: 3 }}>{c.aVista ? c.venc.toLowerCase() : "vence " + c.venc}</Pill>
                      {c.nota && <Pill tipo="p-ok" style={{ marginTop: 3, marginLeft: 4 }}>NF {c.nota} · pelo site</Pill>}
                    </div>
                    <b style={{ whiteSpace: "nowrap" }}>{brl(c.valor)}</b>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Vence na semana seguinte</h2><span className="sub2">{ddmm(mais(s.segunda, 7))} a {ddmm(mais(s.segunda, 12))} · total {brl(vence)} · <Link href="/boletos">ver em Boletos</Link></span></div>
        <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 12 }}>
          {s.vence.map((d, k) => {
            const t = soma(d.itens.map((x) => x.valor));
            return (
              <div key={d.data + k} style={{ border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: "var(--soft)" }}>
                  <b>{DIA[k]} {ddmm(d.data)}</b><b>{brl(t)}</b>
                </div>
                {d.itens.length === 0 && <div className="sub2" style={{ padding: "10px 12px" }}>Nada vence</div>}
                {d.itens.map((x, j) => (
                  <div key={j} style={{ display: "flex", gap: 8, padding: "7px 12px", borderTop: "1px solid var(--line)", fontSize: 13.5 }}>
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{x.fornecedor}{x.nota && <span className="sub2"> · NF {x.nota}</span>}</span>
                    <span style={{ whiteSpace: "nowrap" }}>{brl(x.valor)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card c12"><AtualizarPlanilha titulo="Planilhas de Compras" ultima={lidoEm} erro={erro ?? null} /></div>
      <p className="sub2 c12" style={{ margin: 0 }}>A aba SEMANA é lida de novo a cada 5 minutos; com o botão acima, na hora (e Boletos junto). As compras com a etiqueta “pelo site” são notas fiscais marcadas como Chegou em Compras › Notas fiscais.</p>
    </div>
  );
}
