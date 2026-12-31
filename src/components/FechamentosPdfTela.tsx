// PDF dos fechamentos do mês: o mês inteiro numa folha deitada, um dia por linha (igual ao Resultado do dia).
import { BotaoPdf } from "@/components/BotaoPdf";
import { MesNav } from "@/components/MesNav";
import { brl, num } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import { nomeDoMes } from "@/lib/meses";
import type { LinhaFechPdf } from "@/lib/fechamentosPdf";

const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaSem = (d: string) => SEM[new Date(d + "T12:00:00Z").getUTCDay()];
const v = (x: number) => (x ? num(x, 2) : "–");
const sinal = (x: number) => (Math.abs(x) < 0.005 ? "0,00" : (x > 0 ? "+" : "−") + num(Math.abs(x), 2));

const COLS: [keyof LinhaFechPdf, string][] = [
  ["venda", "Venda"], ["convenio", "Convênio"], ["sangria", "Sangria"], ["temos", "Temos que ter"],
  ["debito", "Débito"], ["credito", "Crédito"], ["alimentacao", "Alimentação"], ["pix", "Pix"], ["laranjinha", "Laranjinha"], ["dinheiro", "Dinheiro"],
  ["total", "Total que temos"],
];

export function FechamentosPdfTela({ mes, atual, linhas, loja = "", logo = null }: { mes: string; atual: string; linhas: LinhaFechPdf[]; loja?: string; logo?: string | null }) {
  const feitos = linhas.filter((l) => l.lancado);
  const soma = (k: keyof LinhaFechPdf) => feitos.reduce((s, l) => s + (l[k] as number), 0);
  const dif = soma("dif");
  const sobras = feitos.filter((l) => l.dif > 0.005).length, faltas = feitos.filter((l) => l.dif < -0.005).length;

  return (
    <div className="grid fpdf">
      <div className="card c12 no-print" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "12px 16px" }}>
        <MesNav mes={mes} atual={atual} caminho="/vendas/pdf" />
        <span className="sub2" style={{ flex: 1, minWidth: 180 }}>O mês inteiro numa folha deitada. Toque em Baixar PDF e escolha “Salvar como PDF”.</span>
        <BotaoPdf />
      </div>

      <style>{"@media print{@page{size:A4 landscape;margin:8mm 10mm}}"}</style>
      <div className="card c12 fpdf-folha">
        <div className="fpdf-cab">
          <div className="pdfc-marca">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem simples só para o papel */}
            {logo && <img src={logo} alt={loja} />}
            <div><b>Fechamentos de caixa · {nomeDoMes(mes)}</b><span>{loja}</span></div>
          </div>
          <dl>
            <div><dt>Venda do mês</dt><dd>{brl(soma("venda"))}</dd></div>
            <div><dt>Dias lançados</dt><dd>{feitos.length}</dd></div>
            <div><dt>Sobrou / faltou</dt><dd>{sobras} / {faltas} dias</dd></div>
            <div><dt>Diferença do mês</dt><dd className={dif < -0.005 ? "neg" : dif > 0.005 ? "pos" : ""}>{sinal(dif)}</dd></div>
          </dl>
        </div>
        <div className="scroll">
          <table className="fpdf-tab">
            <thead>
              <tr><th>Dia</th>{COLS.map(([k, t]) => <th key={k} className={k === "temos" || k === "total" ? "fpdf-destaque" : ""}>{t}</th>)}<th>Diferença</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.data} className={(l.lancado ? "" : "fpdf-vazio ") + (diaSem(l.data) === "dom" ? "fpdf-dom" : "")}>
                  <td className="fpdf-dia">{ddmm(l.data)} <span>{diaSem(l.data)}</span></td>
                  {l.lancado
                    ? COLS.map(([k]) => <td key={k} className={k === "temos" || k === "total" ? "fpdf-destaque" : ""}>{v(l[k] as number)}</td>)
                    : <td colSpan={COLS.length} className="fpdf-semfech">sem fechamento</td>}
                  <td className={"fpdf-dif " + (!l.lancado ? "" : l.dif < -0.005 ? "neg" : l.dif > 0.005 ? "pos" : "")}>{l.lancado ? sinal(l.dif) : ""}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td>Total</td>{COLS.map(([k]) => <td key={k} className={k === "temos" || k === "total" ? "fpdf-destaque" : ""}>{v(soma(k))}</td>)}<td className={"fpdf-dif " + (dif < -0.005 ? "neg" : dif > 0.005 ? "pos" : "")}>{sinal(dif)}</td></tr>
            </tfoot>
          </table>
        </div>
        <p className="fpdf-rodape">Temos que ter = venda − convênio − sangria. Total que temos = débito + crédito + alimentação (Cielo) + Pix + Laranjinha (máquina do Itaú) + dinheiro. Diferença = total que temos − temos que ter (+ sobrou, − faltou). Valores em R$.</p>
      </div>
    </div>
  );
}
