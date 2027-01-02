// Tela do PDF do balanço: escolhe o jeito (por setor ou total por produto) e o setor; o papel sai deitado.
import Link from "next/link";
import { BotaoPdf } from "@/components/BotaoPdf";
import type { Contado, ParaSistema } from "@/lib/planilhas/balanco";

const q = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export function PdfBalancoTela({ modo, setor, setores, titulo, erro, grupos, totais, linhas, loja, logo }: {
  modo: "setor" | "produto"; setor: string; setores: string[]; titulo: string; erro: string | null;
  grupos: { setor: string; linhas: Contado[] }[]; totais: ParaSistema[]; linhas: number; loja: string; logo: string | null;
}) {
  const url = (m: string, s: string) => `/estoque/balanco/pdf?modo=${m}${s ? "&setor=" + encodeURIComponent(s) : ""}`;
  const emitido = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
  return (
    <div className="grid pdfc pdfb">
      <div className="card c12 no-print">
        <div className="ch"><h2>PDF do balanço</h2><Link className="sub2" href="/estoque/balanco">Voltar ao balanço</Link></div>
        <div style={{ padding: "4px 16px 14px", display: "grid", gap: 12 }}>
          <div className="pdfc-atalhos">
            <Link href={url("setor", setor)} scroll={false} className={"btn-sec" + (modo === "setor" ? " ativo" : "")}>Cada contagem, por setor</Link>
            <Link href={url("produto", setor)} scroll={false} className={"btn-sec" + (modo === "produto" ? " ativo" : "")}>Total por produto</Link>
          </div>
          <div className="pdfc-atalhos">
            <Link href={url(modo, "")} scroll={false} className={"btn-sec" + (!setor ? " ativo" : "")}>Todos os setores</Link>
            {setores.map((s) => <Link key={s} href={url(modo, s)} scroll={false} className={"btn-sec" + (s === setor ? " ativo" : "")}>{s}</Link>)}
          </div>
          <div><BotaoPdf /></div>
        </div>
      </div>

      <style>{"@media print{@page{size:A4 landscape;margin:10mm 12mm}}"}</style>
      <div className="c12 pdfc-cab">
        <div className="pdfc-marca">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem simples só para o papel */}
          {logo && <img src={logo} alt={loja} />}
          <div><b>{titulo} · {modo === "produto" ? "Total por produto" : "Contagem por setor"}{setor ? " · " + setor : ""}</b><span>{loja} · emitido em {emitido}</span></div>
        </div>
        <dl>
          <div><dt>Contagens</dt><dd>{linhas}</dd></div>
          <div><dt>Produtos</dt><dd>{totais.length}</dd></div>
          <div><dt>Setores</dt><dd>{grupos.length}</dd></div>
        </dl>
      </div>

      {erro && <div className="card c12"><p className="bal-msg erro" style={{ margin: 16 }}>{erro}</p></div>}
      {!erro && !linhas && <div className="card c12"><div className="soon"><h3>Nada contado{setor ? " em " + setor : ""} ainda</h3></div></div>}

      {modo === "setor" && grupos.map((g) => (
        <div key={g.setor} className="card c12 pdfc-semana">
          <div className="ch"><h2>{g.setor}</h2><b>{g.linhas.length} {g.linhas.length === 1 ? "contagem" : "contagens"}</b></div>
          <div className="scroll">
            <table className="pdfc-tab pdfb-tab">
              <colgroup>{[11, 15, 25, 7, 5, 12, 15, 10].map((w, i) => <col key={i} style={{ width: w + "%" }} />)}</colgroup>
              <thead><tr><th>Data / hora</th><th>Código de barras</th><th>Produto</th><th className="n">Qtd</th><th>Un</th><th>Contado por</th><th>Observação</th><th>No sistema</th></tr></thead>
              <tbody>
                {g.linhas.map((c) => (
                  <tr key={c.linha}>
                    <td className="nw">{c.data.slice(0, 5)}{c.hora ? " " + c.hora : ""}</td>
                    <td className="nw">{c.codigo || "—"}</td>
                    <td className="pdfc-forn">{c.produto || "—"}</td>
                    <td className="n"><b>{q(c.qtd)}</b></td>
                    <td>{c.un}</td>
                    <td>{c.quem}</td>
                    <td className="pdfc-det">{c.obs}</td>
                    <td>{c.lancado ? "✓ SIM" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {modo === "produto" && totais.length > 0 && (
        <div className="card c12 pdfc-semana">
          <div className="ch"><h2>Total por produto</h2><b>{totais.length} produtos</b></div>
          <div className="scroll">
            <table className="pdfc-tab pdfb-tab">
              <colgroup>{[15, 28, 11, 5, 17, 24].map((w, i) => <col key={i} style={{ width: w + "%" }} />)}</colgroup>
              <thead><tr><th>Código de barras</th><th>Produto</th><th className="n">Quantidade total</th><th>Un</th><th>Setores</th><th>Aviso</th></tr></thead>
              <tbody>
                {totais.map((t, i) => (
                  <tr key={i}>
                    <td className="nw">{t.codigo || "—"}</td>
                    <td className="pdfc-forn">{t.produto || "—"}</td>
                    <td className="n"><b>{q(t.qtd)}</b></td>
                    <td>{t.un}</td>
                    <td className="pdfc-det">{t.setores}</td>
                    <td className="pdfc-det">{t.aviso}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
