// Funcionários: custo mensal real por pessoa.
import { Equipe } from "@/components/Equipe";
import { Kpi, Pill, Prog, Titulo } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { func } from "@/lib/dados-exemplo";

export default function Funcionarios() {
  const tot = soma(func.map((f) => f[12])), sal = soma(func.map((f) => f[4])), reg = func.filter((f) => f[3]).length;
  const partes: [string, number][] = [["Salários base", sal], ["Horas extras + DSR", 1068.31], ["Reserva de 13º", 692.94], ["Cesta básica", 400], ["FGTS 8%", 279.7], ["Reserva de 1/3 de férias", 230.98], ["VR de domingos", 224]];
  return (
    <>
      <Titulo titulo="Funcionários" sub="Loja 2 · Mercado Esperança · custo mensal real de cada pessoa" />
      <div className="grid">
        <Kpi icone="users" rotulo="Funcionários" valor={func.length} detalhe={reg + " registrados · " + (func.length - reg) + " sem registro"} />
        <Kpi icone="wallet" rotulo="Custo da folha por mês" valor={brl(tot)} detalhe={"salários " + brl(sal)} />
        <Kpi icone="pct" rotulo="Custo acima do salário" valor="40,0%" detalhe="13º, férias, FGTS, HE e benefícios" />
        <Kpi icone="chart" rotulo="Folha sobre o faturamento" valor={pc(tot / 127213.79)} detalhe={<Pill tipo="p-ok">referência 8% a 12%</Pill>} cor="g" />
        <Equipe>
        <div className="card c6">
          <div className="ch"><h2>Do que é feito o custo</h2></div>
          <div className="cb">
            {partes.map((r) => (
              <div className="kv" key={r[0]}>
                <span style={{ width: 170, flex: "none" }}>{r[0]}</span>
                <Prog pct={(r[1] / sal) * 100} style={{ flex: 1 }} />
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
