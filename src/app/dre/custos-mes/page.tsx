// Custos por mês, por categoria (outubro × novembro).
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl } from "@/lib/formato";
import { BAL } from "@/lib/dados-exemplo";

export default function CustosMes() {
  const maior = Math.max(...BAL.flatMap((b) => [b[1], b[2]]));
  return (
    <div className="grid">
      <Kpi icone="wallet" rotulo="Custos de outubro" valor={brl(27219.08)} />
      <Kpi icone="wallet" rotulo="Custos de novembro" valor={brl(23459.73)} detalhe={<Pill tipo="p-ok">−13,8%</Pill>} cor="g" />
      <Kpi icone="users" rotulo="Folha média" valor={brl(11105.03)} detalhe="por mês" />
      <Kpi icone="chart" rotulo="Investimentos" valor={brl(850)} detalhe="freezer, fora do total" />
      <div className="card c12">
        <div className="ch"><h2>Custos por categoria</h2>
          <div className="legend"><span><i style={{ background: "#d6d3d1" }} />Out/26</span><span><i style={{ background: "var(--brand)" }} />Nov/26</span></div>
        </div>
        <div className="cb">
          {BAL.map((b) => (
            <div className="kv" key={b[0]} style={{ display: "grid", gridTemplateColumns: "minmax(0,150px) minmax(0,1fr) 110px", gap: 12 }}>
              <span>{b[0]}</span>
              <div>
                <Prog pct={(b[1] / maior) * 100} cor="#d6d3d1" style={{ marginBottom: 4 }} />
                <Prog pct={(b[2] / maior) * 100} />
              </div>
              <b style={{ textAlign: "right" }}>{brl(b[2])}<span className="s" style={{ fontWeight: 400 }}>out. {brl(b[1])}</span></b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
