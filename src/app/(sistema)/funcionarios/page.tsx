// Funcionários: custo mensal real por pessoa (aba "Custo por funcionário" da planilha Custos Fixos).
// Salários são dados pessoais (LGPD): só o dono e o gerente da loja veem esta tela.
import { Equipe } from "@/components/Equipe";
import { Kpi, Pill, Prog, Titulo } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { carregarDre } from "@/lib/planilhas/drePagina";

export default async function Funcionarios() {
  const { dados, quadro, papel } = await carregarDre();
  const titulo = <Titulo titulo="Funcionários" sub="Custo mensal real de cada pessoa" />;
  if (!["dono", "gerente"].includes(papel))
    return <>{titulo}<div className="aviso-exemplo">Salários são dados pessoais. Só o dono e o gerente da loja podem ver esta tela.</div></>;
  if (!dados) return <>{titulo}<div className="grid">{quadro}</div></>;
  const func = dados.equipe.pessoas;
  const s = (k: "salario" | "horasExtras" | "res13" | "cesta" | "fgts" | "resFerias" | "vr" | "multaFgts" | "total") => soma(func.map((f) => f[k]));
  const tot = s("total"), sal = s("salario"), reg = func.filter((f) => f.registrado).length;
  const partes: [string, number][] = ([["Salários base", sal], ["Horas extras + DSR", s("horasExtras")], ["Reserva de 13º", s("res13")], ["Cesta básica", s("cesta")], ["FGTS 8%", s("fgts")], ["Reserva de 1/3 de férias", s("resFerias")], ["VR de domingos", s("vr")], ["Reserva multa FGTS", s("multaFgts")]] as [string, number][]).filter((p) => p[1] > 0);
  const { dre } = dados;
  const k = dre.situacao.map((x, i) => (/fechado/i.test(x) ? i : -1)).filter((i) => i >= 0).pop();
  const fat = k != null ? dre.linhas.find((l) => l.conta.startsWith("1."))?.valores[k]?.n ?? null : null;

  return (
    <>
      {titulo}
      <div className="grid">
        {quadro}
        <Kpi icone="users" rotulo="Funcionários" valor={func.length} detalhe={reg + " registrados · " + (func.length - reg) + " sem registro"} />
        <Kpi icone="wallet" rotulo="Custo da folha por mês" valor={brl(tot)} detalhe={"salários " + brl(sal)} />
        <Kpi icone="pct" rotulo="Custo acima do salário" valor={dados.equipe.acimaDoSalario == null ? pc(sal ? tot / sal - 1 : 0) : pc(dados.equipe.acimaDoSalario)} detalhe="13º, férias, FGTS, HE e benefícios" />
        <Kpi icone="chart" rotulo="Folha sobre o faturamento" valor={fat ? pc(tot / fat) : "—"} detalhe={<Pill tipo={fat && tot / fat <= 0.12 ? "p-ok" : "p-warn"}>referência 8% a 12%</Pill>} cor={fat && tot / fat <= 0.12 ? "g" : "y"} />
        <Equipe func={func}>
          <div className="card c6">
            <div className="ch"><h2>Do que é feito o custo</h2></div>
            <div className="cb">
              {partes.map((r) => (
                <div className="kv" key={r[0]}>
                  <span style={{ width: 170, flex: "none" }}>{r[0]}</span>
                  <Prog pct={(r[1] / (sal || 1)) * 100} style={{ flex: 1 }} />
                  <b style={{ width: 100, textAlign: "right" }}>{brl(r[1])}</b>
                </div>
              ))}
            </div>
          </div>
        </Equipe>
      </div>
    </>
  );
}
