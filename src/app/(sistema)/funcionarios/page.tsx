// Funcionários › Equipe e custo (aba "Custo por funcionário" da planilha Custos Fixos + datas salvas no sistema).
// Salários são dados pessoais (LGPD): só o dono e o gerente da loja veem esta tela.
import { Equipe } from "@/components/Equipe";
import { SoGestor } from "@/components/SoGestor";
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { hojeISO } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { custoFixo } from "@/lib/custoFuncionario";
import { CustoRegistrar } from "@/components/CustoRegistrar";
import { folhasDesde, mediaExtras } from "@/lib/folhaHistorico";

export default async function Funcionarios() {
  const { dados, quadro, permitido, pessoas: func, faltaTabela } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;
  const hoje = hojeISO();
  const [ah, mh] = hoje.split("-").map(Number);
  const { linhas } = await folhasDesde(mh === 12 ? `${ah}-01` : `${ah - 1}-${String(mh + 1).padStart(2, "0")}`);
  const mediaHE = new Map([...mediaExtras(linhas)].map(([k, x]) => [k, x.media]));
  const custos = func.map(custoFixo);
  const s = (k: "salario" | "beneficio" | "res13" | "resFerias" | "fgts" | "multaFgts" | "total") => soma(custos.map((c) => c[k]));
  const tot = s("total"), sal = s("salario"), reg = func.filter((f) => f.registrado).length;
  const partes = ([["Salários brutos", sal], ["Benefício (cesta)", s("beneficio")], ["Reserva de 13º", s("res13")], ["Reserva de 1/3 de férias", s("resFerias")], ["FGTS 8%", s("fgts")], ["Reserva multa FGTS", s("multaFgts")]] as [string, number][]).filter((p) => p[1] > 0);
  const { dre } = dados;
  const k = dre.situacao.map((x, i) => (/fechado/i.test(x) ? i : -1)).filter((i) => i >= 0).pop();
  const fat = k != null ? dre.linhas.find((l) => l.conta.startsWith("1."))?.valores[k]?.n ?? null : null;

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="users" rotulo="Funcionários" valor={func.length} detalhe={reg + " registrados · " + (func.length - reg) + " sem registro"} />
      <Kpi icone="wallet" rotulo="Custo da folha por mês" valor={brl(tot)} detalhe={"salários brutos " + brl(sal) + " · sem horas extras"} />
      <Kpi icone="pct" rotulo="Custo acima do salário" valor={pc(sal ? tot / sal - 1 : 0)} detalhe="benefício, 13º, férias e FGTS" />
      <Kpi icone="chart" rotulo="Folha sobre o faturamento" valor={fat ? pc(tot / fat) : "—"} detalhe={<Pill tipo={fat && tot / fat <= 0.12 ? "p-ok" : "p-warn"}>referência 8% a 12%</Pill>} cor={fat && tot / fat <= 0.12 ? "g" : "y"} />
      <Equipe func={func} hoje={hoje} faltaTabela={faltaTabela}>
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
      <CustoRegistrar pessoas={func} hoje={hoje} mediaHE={mediaHE} />
    </div>
  );
}
