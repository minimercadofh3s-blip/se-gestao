// Compras › Semana como na planilha: cada dia é uma coluna, com o que comprou em cima e o que vence embaixo.
// No celular (e telas estreitas), os dias ficam um embaixo do outro: compras do dia e, logo abaixo, o que vence.
import Link from "next/link";
import { brl, soma } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import { mais, separarFornecedor, type SemanaCompras } from "@/lib/planilhas/lerSemana";
import { CompraDoSite } from "./CompraDoSite";
import { CompraManual } from "./CompraManual";

const DIA = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];

export function SemanaGrade({ s, hoje, total, vence }: { s: SemanaCompras; hoje: string; total: number; vence: number }) {
  return (
      <div className="card c12">
        <div className="ch" style={{ flexWrap: "wrap", gap: 6 }}>
          <h2>Semana por dia</h2>
          <span className="sub2">Comprado {brl(total)} · vence de {ddmm(mais(s.segunda, 7))} a {ddmm(mais(s.segunda, 12))}: {brl(vence)} · <Link href="/boletos">ver em Boletos</Link></span>
        </div>
        <div className="cb sem-grade">
          {s.dias.map((d, k) => {
            const t = soma(d.compras.map((c) => c.valor));
            const v = s.vence[k];
            const tv = soma((v?.itens ?? []).map((x) => x.valor));
            const hojeCol = d.data === hoje;
            return [
              <div key={"d" + k} className={"sem-cel sem-dia" + (hojeCol ? " sem-hoje" : "")} style={{ gridColumn: k + 1, gridRow: 1, order: k * 4 }}>
                <b>{DIA[k]} {ddmm(d.data)}</b><b style={{ color: "var(--brand2)" }}>{brl(t)}</b>
              </div>,
              <div key={"c" + k} className={"sem-cel sem-lista" + (hojeCol ? " sem-hoje" : "")} style={{ gridColumn: k + 1, gridRow: 2, order: k * 4 + 1 }}>
                {d.compras.length === 0 && <div className="sem-vazio">Nenhuma compra</div>}
                {d.compras.map((c, j) => c.site ? <CompraDoSite key={c.site.chave} c={{ ...c, site: c.site }} /> : c.manual ? <CompraManual key={c.manual.id} c={{ ...c, manual: c.manual }} /> : (
                  <div key={j} className="sem-item" title={c.fornecedor + " · " + c.venc}>
                    <div className="sem-linha"><span className="sem-f">{separarFornecedor(c.fornecedor).nome}</span><b>{brl(c.valor)}</b></div>
                    <div className="sem-sub">{[separarFornecedor(c.fornecedor).detalhe, c.aVista ? c.venc.toLowerCase() : "vence " + c.venc].filter(Boolean).join(" · ")}</div>
                  </div>
                ))}
              </div>,
              <div key={"vh" + k} className={"sem-cel sem-vh" + (hojeCol ? " sem-hoje" : "")} style={{ gridColumn: k + 1, gridRow: 3, order: k * 4 + 2 }}>
                <span>Vence {v ? ddmm(v.data) : ""}</span><b>{brl(tv)}</b>
              </div>,
              <div key={"v" + k} className={"sem-cel sem-lista sem-fim" + (hojeCol ? " sem-hoje" : "")} style={{ gridColumn: k + 1, gridRow: 4, order: k * 4 + 3 }}>
                {!v?.itens.length && <div className="sem-vazio">Nada vence</div>}
                {v?.itens.map((x, j) => (
                  <div key={j} className="sem-item" title={x.fornecedor + (x.nota ? " · NF " + x.nota : "")}>
                    <div className="sem-linha"><span className="sem-f">{separarFornecedor(x.fornecedor).nome}</span><span>{brl(x.valor)}</span></div>
                  </div>
                ))}
              </div>,
            ];
          })}
        </div>
      </div>
  );
}
