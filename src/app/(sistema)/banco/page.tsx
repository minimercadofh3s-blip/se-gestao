// Banco › Visão geral
import { GraficoSaldoSemanal } from "@/components/Graficos";
import { Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { saidas } from "@/lib/dados-exemplo";

export default function VisaoGeral() {
  const ts = soma(saidas.map((s) => s[1]));
  return (
    <div className="grid">
      <div className="card c4">
        <div className="ch"><h2>Saldo no fim de cada semana</h2><span className="sub2">novembro</span></div>
        <div className="cb"><GraficoSaldoSemanal /></div>
      </div>
      <div className="card c8">
        <div className="ch"><h2>Para onde foi o dinheiro</h2><span className="sub2">saídas da empresa em novembro · {brl(ts)}</span></div>
        <div className="cb">
          {saidas.map((s) => (
            <div className="kv" key={s[0]}>
              <span style={{ width: 200, flex: "none" }}>{s[0]}<span className="s">{s[2]}</span></span>
              <Prog pct={(s[1] / saidas[0][1]) * 100} cor={s[2] !== "Empresa" ? "#a8a29e" : undefined} style={{ flex: 1 }} />
              <span style={{ width: 52, textAlign: "right", color: "var(--mute)" }}>{pc(s[1] / ts)}</span>
              <b style={{ width: 110, textAlign: "right" }}>{brl(s[1])}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="card c12">
        <div className="ch"><h2>Empréstimos e antecipações</h2></div>
        <div className="cb">
          <div className="kv"><span>FH Prestação de Serviço <span className="s">empréstimo de 20/10 · devolução a definir</span></span><b>{brl(6420)}</b></div>
          <div className="kv"><span>Antecipação de cartão</span><Pill tipo="p-ok">Nenhuma</Pill></div>
          <div className="kv"><span>Cheque especial</span><Pill tipo="p-mute">Não informado</Pill></div>
        </div>
      </div>
    </div>
  );
}
