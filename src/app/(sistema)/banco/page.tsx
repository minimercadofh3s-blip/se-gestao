// Banco › Visão geral: saldo no fim de cada semana e para onde foi o dinheiro (planilha Conciliação Bancária Itaú).
import { redirect } from "next/navigation";
import { GraficoSaldoSemanal } from "@/components/Graficos";
import { Pill, Prog } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import { lojaAtual } from "@/lib/dados";
import { nomeMes, quandoFoi } from "@/lib/datas";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";
import { normal } from "@/lib/planilhas/lerCompras";

export default async function VisaoGeral() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const c = await conciliacoesDaLoja(sessao.loja.cnpj);
  const ult = c?.lista.at(-1);
  if (!ult) {
    return (
      <div className="card"><div className="soon">
        <h3>Conciliação ainda não ligada</h3>
        <p>{c?.erro ?? "Coloque a planilha de Conciliação Bancária Itaú na pasta SE Gestão do Drive para ver o resumo do banco aqui."}</p>
      </div></div>
    );
  }
  const semanas = ult.semanas.filter((s) => s.saldoFinal !== null).map((s) => ({ rotulo: s.semana, saldo: s.saldoFinal! }));
  const grupos = [...ult.grupos].sort((a, b) => b.total - a.total);
  const maior = Math.max(1, ...grupos.map((g) => g.total));
  const mes = nomeMes(ult.mes + "-01");
  const pessoal = (t: string) => !normal(t).startsWith("EMPRESA");

  return (
    <div className="grid">
      <div className="card c4">
        <div className="ch"><h2>Saldo no fim de cada semana</h2><span className="sub2">{mes}</span></div>
        <div className="cb"><GraficoSaldoSemanal dados={semanas} /></div>
      </div>
      <div className="card c8">
        <div className="ch"><h2>Para onde foi o dinheiro</h2><span className="sub2">saídas de {mes} · {brl(ult.totalSaidas)}</span></div>
        <div className="cb">
          {grupos.map((g) => (
            <div className="kv" key={g.grupo}>
              <span style={{ width: 210, flex: "none" }}>{g.grupo}<span className="s">{g.tipo}</span></span>
              <Prog pct={(g.total / maior) * 100} cor={pessoal(g.tipo) ? "#a8a29e" : undefined} style={{ flex: 1 }} />
              <span className="hide-s" style={{ width: 52, textAlign: "right", color: "var(--mute)" }}>{pc(g.total / (ult.totalSaidas || 1))}</span>
              <b style={{ width: 110, textAlign: "right" }}>{brl(g.total)}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="card c12">
        <div className="ch"><h2>Semanas de {mes}</h2><span className="sub2">lido da planilha de conciliação em {quandoFoi(c!.lidoEm)}</span></div>
        <div className="cb">
          {ult.semanas.map((s) => (
            <div className="kv" key={s.semana}>
              <span>{s.semana}</span>
              <b>{s.saldoFinal !== null ? brl(s.saldoFinal) : ""} <Pill tipo={/bateu/i.test(s.bate) ? "p-ok" : "p-mute"}>{s.bate || "—"}</Pill></b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
