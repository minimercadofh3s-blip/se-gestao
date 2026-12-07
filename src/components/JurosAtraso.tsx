// DRE › Juros e multa por boleto pago com atraso (lidos do extrato do Itaú). Só mostra: não escreve na planilha da DRE.
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import { normal } from "@/lib/planilhas/lerCompras";
import { mesDaDre } from "@/lib/criaFluxoDcc";
import type { Atraso, ResumoMes } from "@/lib/jurosAtraso";
import type { Dre } from "@/lib/planilhas/lerDre";

const MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const dr = (v: number) => (v < 0 ? "(" + brl(-v) + ")" : brl(v)); // negativo entre parênteses, como na DRE
const rotulo = (aaaamm: string) => MES[Number(aaaamm.slice(5, 7)) - 1] + "/" + aaaamm.slice(2, 4);

export function JurosAtraso({ dre, lista, meses }: { dre: Dre; lista: Atraso[]; meses: ResumoMes[] }) {
  const fin = dre.linhas.find((l) => normal(l.conta).includes("DESPESAS FINANCEIRAS"));
  const lucro = dre.linhas.find((l) => normal(l.conta).startsWith("13."));
  // Os meses da DRE + o mês em andamento, se tiver juros
  const daDre = dre.meses.map((r, i) => ({ mes: mesDaDre(r), i })).filter((x): x is { mes: string; i: number } => !!x.mes);
  const linhas = [...daDre.map((x) => ({ mes: x.mes, i: x.i as number | null })), ...meses.filter((m) => !daDre.some((x) => x.mes === m.mes) && m.competencia > 0).map((m) => ({ mes: m.mes, i: null }))]
    .sort((a, b) => (a.mes < b.mes ? -1 : 1));
  const total = lista.reduce((a, x) => a + x.juros, 0);
  const comJuros = lista.filter((x) => x.juros > 0);
  const semJuros = lista.length - comJuros.length;

  return (
    <div className="card c12">
      <div className="ch">
        <h2>Juros e multa por boleto pago com atraso</h2>
        <span className="sub2">Lidos do extrato do Itaú: o que foi pago a mais que o valor do boleto</span>
      </div>
      <div className="ja-tese">
        Contabilmente, o valor do boleto é a compra (já está no CMV). O que passou disso são <b>juros e multa de mora</b>: uma <b>despesa financeira</b> (linha 10 da DRE), não custo de mercadoria.
        Pelo <b>regime de competência</b>, os juros correm a cada dia de atraso, então o valor é repartido entre os meses do atraso. No caixa (DCC), conta no dia em que foi pago.
      </div>
      <div className="scroll"><table>
        <thead><tr><th>Mês</th><th className="n">Juros do mês</th><th className="n hide-s">Despesas financeiras (planilha)</th><th className="n">Com os juros</th><th className="n hide-s">Lucro líquido (planilha)</th><th className="n">Lucro com os juros</th></tr></thead>
        <tbody>
          {linhas.map(({ mes, i }) => {
            const j = meses.find((m) => m.mes === mes)?.competencia ?? 0;
            const f = i != null ? fin?.valores[i]?.n ?? null : null;
            const l = i != null ? lucro?.valores[i]?.n ?? null : null;
            return (
              <tr key={mes}>
                <td><b>{rotulo(mes)}</b>{i == null && <span className="s">Mês em andamento</span>}</td>
                <td className="n" style={j ? { color: "var(--bad)", fontWeight: 600 } : { color: "var(--mute)" }}>{j ? "(" + brl(j) + ")" : "–"}</td>
                <td className="n hide-s">{f == null ? "–" : dr(f)}</td>
                <td className="n">{f == null ? (j ? dr(-j) : "–") : dr(f - j)}</td>
                <td className="n hide-s">{l == null ? "–" : dr(l)}</td>
                <td className="n"><b>{l == null ? "–" : dr(l - j)}</b></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>

      <div className="ja-sub">
        <h3>Boletos pagos com atraso</h3>
        <span className="sub2">
          {lista.length
            ? `${lista.length} ${lista.length > 1 ? "boletos" : "boleto"} no período · ${brl(total)} de juros e multa` + (semJuros ? ` · ${semJuros} sem cobrança de juros` : "")
            : "Nenhum boleto pago depois do dia de pagar, pelo extrato anexado."}
        </span>
      </div>
      {lista.length > 0 && (
        <div className="scroll"><table>
          <thead><tr><th>Fornecedor</th><th>Venceu</th><th>Pago em</th><th className="n">Atraso</th><th className="n hide-s">Boleto</th><th className="n hide-s">Pago</th><th className="n">Juros e multa</th></tr></thead>
          <tbody>
            {lista.slice(0, 40).map((a) => (
              <tr key={a.id}>
                <td><b>{a.fornecedor}</b>{a.documento && <span className="s">{a.documento}</span>}</td>
                <td>{ddmm(a.vencimento)}</td>
                <td>{ddmm(a.pagoEm)}</td>
                <td className="n">{a.dias} {a.dias > 1 ? "dias" : "dia"}</td>
                <td className="n hide-s">{brl(a.valor)}</td>
                <td className="n hide-s">{brl(a.pago)}</td>
                <td className="n" style={a.juros ? { color: "var(--bad)", fontWeight: 600 } : { color: "var(--mute)" }}>{a.juros ? brl(a.juros) : "Sem juros"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <p className="ja-nota">
        A planilha da DRE não é alterada: o site soma os juros só aqui. A linha 10 da planilha hoje traz empréstimo e tarifas; se um dia você lançar esses juros lá também, eles contam em dobro.
        Boleto pago em dinheiro ou sangria não aparece no extrato e fica de fora.
      </p>
    </div>
  );
}
