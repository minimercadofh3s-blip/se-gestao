// Banco › Recebimentos por forma de pagamento (fechamentos do mês, planilha Fluxo de Caixa).
import { redirect } from "next/navigation";
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO, nomeMes } from "@/lib/datas";
import { diasDoMes } from "@/lib/fluxo";

export default async function Recebimentos() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const hoje = hojeISO();
  const dias = diasDoMes(hoje.slice(0, 7));
  const f = await fechamentosDaLoja(sessao.loja.id, dias[0], dias[dias.length - 1]);
  const s = (k: "dinheiro" | "debito" | "credito" | "alimentacao" | "convenio" | "pix") => soma(f.map((x) => x[k]));
  const receb: [string, number, string, string][] = [
    ["Débito", s("debito"), "D+1 útil", "Itaú"],
    ["Crédito", s("credito"), "D+30", "Cielo (antecipar)"],
    ["Pix", s("pix"), "na hora", "Itaú"],
    ["Alimentação (vale)", s("alimentacao"), "D+30", "Cielo (antecipar)"],
    ["Dinheiro", s("dinheiro"), "na hora", "Caixa da loja"],
    ["Convênio", s("convenio"), "fechamento mensal", "A receber"],
  ];
  receb.sort((a, b) => b[1] - a[1]);
  const t = soma(receb.map((r) => r[1])) || 1;
  const banco = soma(receb.filter((r) => r[3] === "Itaú").map((r) => r[1]));
  const lancados = f.filter((x) => x.vendaSistema > 0).length;
  const mes = nomeMes(dias[0]);

  return (
    <div className="grid">
      <Kpi icone="card" rotulo={"Recebido em " + mes} valor={brl(t === 1 ? 0 : t)} detalhe={lancados + (lancados === 1 ? " dia de venda" : " dias de venda")} />
      <Kpi icone="swap" rotulo="Cai no banco" valor={brl(banco)} detalhe={pc(banco / t) + " das vendas"} />
      <Kpi icone="cash" rotulo="Fica no caixa" valor={brl(s("dinheiro"))} detalhe="Dinheiro, usado para fornecedores" />
      <Kpi icone="users" rotulo="Convênio a receber" valor={brl(s("convenio"))} detalhe="Fechamento mensal" />
      <div className="card c12">
        <div className="ch"><h2>Recebimentos por forma de pagamento</h2><span className="sub2">Prazos de liquidação · {mes}</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Forma</th><th>Prazo</th><th className="hide-s">Destino</th><th style={{ width: "30%" }} className="hide-s">Participação</th><th className="n">Valor</th></tr></thead>
          <tbody>
            {receb.map((r) => (
              <tr key={r[0]}>
                <td><b>{r[0]}</b></td>
                <td><Pill tipo="p-mute">{r[2]}</Pill></td>
                <td className="hide-s">{r[3]}</td>
                <td className="hide-s"><div style={{ display: "flex", gap: 10, alignItems: "center" }}><Prog pct={(r[1] / t) * 100} style={{ flex: 1 }} /><span style={{ color: "var(--mute)", width: 46, textAlign: "right" }}>{pc(r[1] / t)}</span></div></td>
                <td className="n">{brl(r[1])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(t === 1 ? 0 : t)}</td></tr></tfoot>
        </table></div>
      </div>
    </div>
  );
}
