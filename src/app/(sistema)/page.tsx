// Painel: indicadores do dia, pendências por gravidade e próximos pagamentos.
import Link from "next/link";
import { Ico } from "@/components/Icone";
import { Kpi, Pill, Titulo } from "@/components/ui";
import { brl, dd, pct, soma } from "@/lib/formato";
import { contas, hoje, totHoje, HOJE, HOJE_TEXTO, pendencias, SALDO, semA, semB, LOJA } from "@/lib/dados-exemplo";

export default function Painel() {
  const abertos = (d: number) => contas.filter((c) => !c[5] && c[0] === d);
  const tot7 = soma(contas.filter((c) => !c[5] && c[0] >= HOJE && c[0] <= 11).map((c) => c[3]));
  return (
    <>
      <Titulo titulo="Painel" sub={HOJE_TEXTO} />
      <div className="grid">
        <Kpi icone="wallet" rotulo="Saldo Itaú (03/12)" valor={brl(SALDO)} detalhe={"conta " + LOJA.banco.conta} />
        <Kpi icone="cal" rotulo="A pagar hoje" valor={brl(totHoje)} detalhe={<Pill tipo="p-warn">{hoje.length} boletos</Pill>} cor="y" />
        <Kpi icone="chart" rotulo="Venda da semana" valor={brl(semA)} detalhe={<><Pill tipo="p-ok">{pct(semA / semB - 1)}</Pill> vs semana anterior</>} cor="g" />
        <Kpi icone="pct" rotulo="CMV do mês" valor="68,7%" detalhe={<Pill tipo="p-ok">meta 70%</Pill>} cor="g" />

        <div className="card c8">
          <div className="ch"><h2>Pendências</h2><span className="sub2">{pendencias.length} itens pedem atenção</span></div>
          {pendencias.map((p) => (
            <div className="task" key={p[1]}>
              <Ico nome="alert" cor={p[0] === "bad" ? "r" : "y"} />
              <div><b>{p[1]}</b><p>{p[2]}</p></div>
              <Link className="n" href={p[4]}>{p[3]}</Link>
            </div>
          ))}
        </div>

        <div className="card c4">
          <div className="ch"><h2>Próximos pagamentos</h2><Link className="sub2" href="/banco/agenda">ver agenda</Link></div>
          <div className="cb">
            {[4, 7, 8, 9, 10, 11].map((d) => {
              const l = abertos(d);
              return (
                <div className="kv" key={d}>
                  <span>{dd(d)} <span style={{ color: "var(--mute)" }}>· {l.length} boletos</span></span>
                  <b>{brl(soma(l.map((c) => c[3])))}</b>
                </div>
              );
            })}
            <div className="kv tot"><span>Total 7 dias</span><b>{brl(tot7)}</b></div>
          </div>
        </div>
      </div>
    </>
  );
}
