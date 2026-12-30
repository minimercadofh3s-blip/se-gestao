// Tela do PDF das compras (período, resumo e uma tabela por semana). Os dados vêm de Compras › PDF.
import Link from "next/link";
import { Kpi } from "@/components/ui";
import { BotaoPdf } from "@/components/BotaoPdf";
import { brl, soma } from "@/lib/formato";
import { ddmm, ddmmaaaa } from "@/lib/datas";
import { mais, separarFornecedor, type CompraDia, type DiaSemana } from "@/lib/planilhas/lerSemana";

const SEM = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const diaSem = (d: string) => SEM[new Date(d + "T12:00:00Z").getUTCDay()];

export type BlocoSemana = { segunda: string; dias: DiaSemana[] };

export function PdfComprasTela({ de, ate, atalhos, blocos, erro, loja = "", logo = null }: { de: string; ate: string; atalhos: [string, string, string][]; blocos: BlocoSemana[]; erro?: string | null; loja?: string; logo?: string | null }) {
  const todas: CompraDia[] = blocos.flatMap((s) => s.dias.flatMap((d) => d.compras));
  const total = soma(todas.map((c) => c.valor));
  const aVista = soma(todas.filter((c) => c.aVista).map((c) => c.valor));
  const periodo = de === ate ? ddmmaaaa(de) : `${ddmmaaaa(de)} a ${ddmmaaaa(ate)}`;

  return (
    <div className="grid pdfc">
      <div className="card c12 no-print">
        <div className="ch"><h2>PDF das compras</h2><span className="sub2">Escolha o período e toque em Baixar PDF</span></div>
        <div style={{ padding: "4px 16px 14px", display: "grid", gap: 12 }}>
          <div className="pdfc-atalhos">
            {atalhos.map(([t, a, b]) => (
              <Link key={t} href={`/compras/pdf?de=${a}&ate=${b}`} scroll={false} className={"btn-sec" + (a === de && b === ate ? " ativo" : "")}>{t}</Link>
            ))}
          </div>
          <form method="get" className="pdfc-form">
            <label>De<input type="date" name="de" defaultValue={de} required /></label>
            <label>Até<input type="date" name="ate" defaultValue={ate} required /></label>
            <button type="submit" className="btn-sec">Mostrar</button>
            <BotaoPdf />
          </form>
        </div>
      </div>

      {/* Só no papel: folha deitada (A4 horizontal) e cabeçalho com o resumo numa linha */}
      <style>{"@media print{@page{size:A4 landscape;margin:10mm 12mm}}"}</style>
      <div className="c12 pdfc-cab">
        <div className="pdfc-marca">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem simples só para o papel */}
          {logo && <img src={logo} alt={loja} />}
          <div><b>Compras · {periodo}</b><span>{loja}</span></div>
        </div>
        <dl>
          <div><dt>Total</dt><dd>{brl(total)}</dd></div>
          <div><dt>A prazo</dt><dd>{brl(total - aVista)}</dd></div>
          <div><dt>À vista</dt><dd>{brl(aVista)}</dd></div>
          <div><dt>Compras</dt><dd>{todas.length}</dd></div>
        </dl>
      </div>

      <Kpi icone="cart" rotulo="Comprado no período" valor={brl(total)} detalhe={periodo} />
      <Kpi icone="card" rotulo="A prazo (boleto)" valor={brl(total - aVista)} detalhe="Vence nas próximas semanas" />
      <Kpi icone="cash" rotulo="À vista" valor={brl(aVista)} detalhe="Dinheiro, Pix, sangria e cartão" />
      <Kpi icone="list" rotulo="Compras" valor={String(todas.length)} detalhe={blocos.length + (blocos.length === 1 ? " semana" : " semanas")} />

      {!blocos.length && (
        <div className="card c12"><div className="soon"><h3>Nenhuma compra nesse período</h3><p>{erro ?? "As compras vêm das abas SEMANA das planilhas de Compras, das notas que chegaram e das compras lançadas à mão."}</p></div></div>
      )}

      {blocos.map((s) => {
        const totS = soma(s.dias.flatMap((d) => d.compras.map((c) => c.valor)));
        return (
          <div key={s.segunda} className="card c12 pdfc-semana">
            <div className="ch"><h2>Semana de {ddmm(s.segunda)} a {ddmm(mais(s.segunda, 6))}</h2><b>{brl(totS)}</b></div>
            <div className="scroll">
              <table className="pdfc-tab">
                <thead><tr><th>Dia</th><th>Fornecedor</th><th>Nota / detalhe</th><th>Vence / forma</th><th style={{ textAlign: "right" }}>Valor</th></tr></thead>
                <tbody>
                  {s.dias.map((d) => {
                    const totD = soma(d.compras.map((c) => c.valor));
                    return [
                      ...d.compras.map((c, j) => {
                        const f = separarFornecedor(c.fornecedor);
                        return (
                          <tr key={d.data + j}>
                            <td className="pdfc-dia">{j === 0 ? `${diaSem(d.data)} ${ddmm(d.data)}` : ""}</td>
                            <td className="pdfc-forn">{f.nome}</td>
                            <td className="pdfc-det">{f.detalhe ?? ""}</td>
                            <td>{c.aVista ? c.venc.toLowerCase() : "vence " + c.venc}</td>
                            <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{brl(c.valor)}</td>
                          </tr>
                        );
                      }),
                      <tr key={d.data + "t"} className="pdfc-subt"><td></td><td colSpan={3}>Total do dia</td><td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{brl(totD)}</td></tr>,
                    ];
                  })}
                </tbody>
                <tfoot><tr><td colSpan={4}>Total da semana</td><td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{brl(totS)}</td></tr></tfoot>
              </table>
            </div>
          </div>
        );
      })}

      {blocos.length > 1 && (
        <div className="card c12 pdfc-total"><span>Total de {periodo}</span><b>{brl(total)}</b></div>
      )}
    </div>
  );
}
