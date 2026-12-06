// Compras › Mês e provisão: quanto já comprei, quanto ainda posso comprar (CMV provisionado) e por fornecedor.
// Compras do dia vêm do Fluxo de Caixa; notas e boletos, das planilhas de Compras (aba BASE DE NOTAS).
import { redirect } from "next/navigation";
import { Kpi, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual, vendaTotalDosMeses } from "@/lib/dados";
import { ddmm, hojeISO, nomeMes, somarDias } from "@/lib/datas";
import { diasDoMes, mediaMeses, resumoCmv } from "@/lib/fluxo";
import { somarMes } from "@/lib/meses";

export default async function MesCompras() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const lojaId = sessao.loja.id;
  const hoje = hojeISO();
  const mes = hoje.slice(0, 7);
  const dias = diasDoMes(mes);
  const inicio = dias[0], fim = dias[dias.length - 1];
  const anteriores = [somarMes(mes, -3), somarMes(mes, -2), somarMes(mes, -1)];
  const [doMes, boletos, totais] = await Promise.all([
    fechamentosDaLoja(lojaId, inicio, fim),
    boletosDaLoja(lojaId, inicio, somarDias(fim, 5)),
    vendaTotalDosMeses(lojaId, anteriores),
  ]);
  const doMesB = boletos.filter((b) => b.vencimento >= inicio && b.vencimento <= fim);
  const r = resumoCmv(mediaMeses(totais), doMes, soma(doMesB.map((b) => b.valor)), dias.filter((d) => d >= hoje).length);

  const porForn = new Map<string, { n: number; total: number; aberto: number }>();
  for (const b of doMesB) {
    const k = b.fornecedor.toUpperCase();
    const v = porForn.get(k) ?? { n: 0, total: 0, aberto: 0 };
    v.n++; v.total += b.valor; if (!b.pago) v.aberto += b.valor;
    porForn.set(k, v);
  }
  const fornecedores = [...porForn.entries()].sort((a, b) => b[1].total - a[1].total);
  const maxF = Math.max(1, ...fornecedores.map((f) => f[1].total));

  const semanas: { de: string; ate: string; compras: number }[] = [];
  for (const d of dias) {
    const dow = new Date(d + "T12:00:00Z").getUTCDay();
    if (!semanas.length || dow === 1) semanas.push({ de: d, ate: d, compras: 0 });
    const s = semanas[semanas.length - 1];
    s.ate = d;
    s.compras += doMes.find((f) => f.data === d)?.compras ?? 0;
  }
  const nome = nomeMes(inicio);

  return (
    <div className="grid">
      <Kpi icone="cart" rotulo={"Compras de " + nome} valor={brl(r.compras)} detalhe="Compras realizadas (Fluxo de Caixa)" />
      <Kpi icone="wallet" rotulo="Provisão do mês" valor={brl(r.provisao)} detalhe={"venda prevista " + brl(r.vendaPrevista) + " × 70%"} />
      <Kpi icone="check" rotulo="Ainda posso comprar" valor={brl(r.aindaPossoComprar)}
        detalhe={<><Prog pct={r.pctUsada * 100} style={{ width: "100%" }} />{pc(r.pctUsada)} da provisão usada</>} cor={r.aindaPossoComprar < 0 ? "r" : "g"} />
      <Kpi icone="cal" rotulo="Média por dia permitida" valor={r.mediaPorDia === null ? "—" : brl(r.mediaPorDia)} detalhe={"até " + ddmm(fim)} />

      <div className="card c7">
        <div className="ch"><h2>Notas por fornecedor</h2><span className="sub2">Boletos que vencem em {nome}</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Fornecedor</th><th className="hide-s" /><th className="n">Notas</th><th className="n">Em aberto</th><th className="n">Total</th></tr></thead>
          <tbody>{fornecedores.map(([f, v]) => (
            <tr key={f}><td><b>{f}</b></td><td className="hide-s" style={{ width: "28%" }}><Prog pct={(v.total / maxF) * 100} /></td>
              <td className="n">{v.n}</td><td className="n">{v.aberto ? brl(v.aberto) : <span style={{ color: "var(--ok)" }}>pago</span>}</td><td className="n">{brl(v.total)}</td></tr>
          ))}</tbody>
          <tfoot><tr><td>Total</td><td className="hide-s" /><td className="n">{doMesB.length}</td><td className="n">{brl(soma(doMesB.filter((b) => !b.pago).map((b) => b.valor)))}</td><td className="n">{brl(soma(doMesB.map((b) => b.valor)))}</td></tr></tfoot>
        </table></div>
      </div>

      <div className="card c5">
        <div className="ch"><h2>Compras por semana</h2><span className="sub2">Compras realizadas</span></div>
        <div className="scroll"><table>
          <tbody>{semanas.map((s) => (
            <tr key={s.de}><td>{ddmm(s.de)} a {ddmm(s.ate)}</td><td className="n">{s.compras ? brl(s.compras) : <span style={{ color: "var(--mute)" }}>—</span>}</td></tr>
          ))}</tbody>
          <tfoot><tr><td>Total</td><td className="n">{brl(r.compras)}</td></tr></tfoot>
        </table></div>
      </div>
    </div>
  );
}
