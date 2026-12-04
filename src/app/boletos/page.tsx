// Boletos: contas a pagar.
import { ListaBoletos } from "@/components/ListaBoletos";
import { Kpi, Pill, Prog, Titulo } from "@/components/ui";
import { brl } from "@/lib/formato";
import { contas, totMes, pago, atrasados } from "@/lib/dados-exemplo";

export default function Boletos() {
  return (
    <>
      <Titulo titulo="Boletos" sub="Contas a pagar de dezembro de 2026" />
      <div className="grid">
        <Kpi icone="list" rotulo="Total do mês" valor={brl(totMes)} detalhe={contas.length + " boletos lançados"} />
        <Kpi icone="check" rotulo="Pago" valor={brl(pago)} detalhe={<Pill tipo="p-ok">{Math.round((pago / totMes) * 100)}% do mês</Pill>} cor="g" />
        <Kpi icone="alert" rotulo="Em aberto" valor={brl(totMes - pago)} detalhe={<Pill tipo="p-bad">{atrasados.length} atrasado</Pill>} cor="y" />
        <Kpi icone="pct" rotulo="Teto do mês usado" valor="40,1%" detalhe={<><Prog pct={40.1} style={{ width: "100%" }} />{brl(53733.63)} ainda pode vencer</>} />
        <ListaBoletos />
      </div>
    </>
  );
}
