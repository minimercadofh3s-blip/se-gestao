// Funcionários › Histórico da folha: custo real mês a mês (das folhas lançadas) e média de horas extras por pessoa.
// Salários são dados pessoais (LGPD): só o dono e o gerente veem esta tela.
import Link from "next/link";
import { GraficoFolha } from "@/components/Graficos";
import { SoGestor } from "@/components/SoGestor";
import { Kpi } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { hojeISO } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { custoFixo } from "@/lib/custoFuncionario";
import { custoReal } from "@/lib/holerite";
import { folhasDesde } from "@/lib/folhaHistorico";

const ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const rot = (m: string) => ABREV[Number(m.slice(5)) - 1] + "/" + m.slice(2, 4);

export default async function Historico() {
  const { dados, quadro, permitido, pessoas: equipe } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;
  const hoje = hojeISO();
  const [a, m] = hoje.split("-").map(Number);
  const desde = m === 12 ? `${a}-01` : `${a - 1}-${String(m + 1).padStart(2, "0")}`; // últimos 12 meses
  const { linhas, erro } = await folhasDesde(desde);

  const info = new Map(equipe.map((p) => [p.nome, p]));
  const comCusto = linhas.map((l) => {
    const p = info.get(l.nome);
    return { ...l, real: custoReal(l.v, (p?.res13 ?? 1) > 0, (p?.resFerias ?? 1) > 0).total, extras: l.v.horasExtras + l.v.domingos };
  });
  const meses = [...new Set(comCusto.map((l) => l.mes))].sort();
  const porMes = meses.map((mes) => {
    const l = comCusto.filter((x) => x.mes === mes);
    return { mes, real: soma(l.map((x) => x.real)), extras: soma(l.map((x) => x.extras)), pessoas: l.length };
  });
  const previsto = soma(equipe.map((p) => custoFixo(p).total));
  const media = porMes.length ? soma(porMes.map((x) => x.real)) / porMes.length : 0;
  const mediaExtras = porMes.length ? soma(porMes.map((x) => x.extras)) / porMes.length : 0;
  const ultimo = porMes[porMes.length - 1];

  const pessoas = equipe.map((p) => {
    const l = comCusto.filter((x) => x.nome === p.nome);
    return {
      nome: p.nome, meses: l.length,
      mediaReal: l.length ? soma(l.map((x) => x.real)) / l.length : null,
      mediaExtras: l.length ? soma(l.map((x) => x.extras)) / l.length : null,
      previsto: custoFixo(p).total,
    };
  });

  return (
    <div className="grid">
      {quadro}
      {erro && <div className="card c12"><div className="cb"><p style={{ color: "var(--bad)", fontWeight: 600, margin: 0 }}>Falta criar a folha no Supabase (etapa 8).</p></div></div>}
      <Kpi icone="wallet" rotulo="Custo real médio por mês" valor={porMes.length ? brl(media) : "—"} detalhe={porMes.length + (porMes.length === 1 ? " mês lançado" : " meses lançados")} />
      <Kpi icone="chart" rotulo="Previsto hoje (custo fixo)" valor={brl(previsto)} detalhe={porMes.length ? "média " + (media >= previsto ? "acima" : "abaixo") + " em " + brl(Math.abs(media - previsto)) : "sem horas extras"} cor={porMes.length && media > previsto * 1.05 ? "y" : "g"} />
      <Kpi icone="up" rotulo="Extras por mês (média)" valor={porMes.length ? brl(mediaExtras) : "—"} detalhe="horas extras e domingos" />
      <Kpi icone="cal" rotulo="Último mês lançado" valor={ultimo ? brl(ultimo.real) : "—"} detalhe={ultimo ? rot(ultimo.mes) + " · " + ultimo.pessoas + " de " + equipe.length + " pessoas" : "nenhum ainda"} />

      <div className="card c12">
        <div className="ch"><h2>Custo real da folha, mês a mês</h2><span className="sub2">barras = custo real · linha tracejada = previsto hoje</span></div>
        <div className="cb">
          {porMes.length === 0
            ? <p className="sub2" style={{ margin: 0 }}>Ainda não há folha lançada. Lance na aba <Link href="/funcionarios/folha">Folha do mês</Link> e o histórico aparece aqui.</p>
            : <GraficoFolha dados={porMes.map((x) => ({ rotulo: rot(x.mes), valor: x.real }))} previsto={previsto} />}
        </div>
      </div>

      {porMes.length > 0 && (
        <div className="card c6">
          <div className="ch"><h2>Por mês</h2></div>
          <table>
            <thead><tr><th>Mês</th><th className="n">Custo real</th><th className="n">Extras</th><th className="n hide-s">Pessoas</th></tr></thead>
            <tbody>
              {[...porMes].reverse().map((x) => (
                <tr key={x.mes}>
                  <td><Link href={"/funcionarios/folha?mes=" + x.mes}><b>{rot(x.mes)}</b></Link></td>
                  <td className="n"><b>{brl(x.real)}</b></td>
                  <td className="n">{brl(x.extras)}</td>
                  <td className="n hide-s">{x.pessoas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className={"card " + (porMes.length ? "c6" : "c12")}>
        <div className="ch"><h2>Por funcionário</h2><span className="sub2">média dos meses lançados</span></div>
        <table>
          <thead><tr><th>Funcionário</th><th className="n">Custo real</th><th className="n">Extras</th><th className="n hide-s">Previsto</th></tr></thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.nome}>
                <td><b>{p.nome.split(" ")[0]}</b><span className="s sub2" style={{ display: "block" }}>{p.meses ? p.meses + (p.meses === 1 ? " mês" : " meses") : "sem folha"}</span></td>
                <td className="n" style={{ color: p.mediaReal != null && p.mediaReal > p.previsto * 1.05 ? "var(--bad)" : undefined }}><b>{p.mediaReal != null ? brl(p.mediaReal) : "—"}</b></td>
                <td className="n">{p.mediaExtras != null ? brl(p.mediaExtras) : "—"}</td>
                <td className="n hide-s">{brl(p.previsto)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
