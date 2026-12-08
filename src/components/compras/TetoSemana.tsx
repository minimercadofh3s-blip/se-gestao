// Compras › Teto: o quadro de uma semana (regra da planilha Fluxo Semanal) e o pedido de hoje.
import { Pill } from "@/components/ui";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import type { PedidoHoje, TetoSemana } from "@/lib/tetoCompras";
import type { FixaMedia } from "@/lib/fixasSemana";

const DIAS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];
export const dia = (iso: string) => `${DIAS[new Date(iso + "T12:00:00Z").getUTCDay()]} ${ddmm(iso)}`;
export const sinal = (v: number) => (v < 0 ? "− " : "") + brl(Math.abs(v));

export function Semana({ s, titulo, sub, antes }: { s: TetoSemana; titulo: string; sub: string; antes: boolean }) {
  return (
    <div className="card c6">
      <div className="ch"><h2>{titulo}</h2><span className="sub2">{sub}</span></div>
      <div className="cb">
        <div className="kv"><span>Débito que cai no banco<small>dia útil seguinte, sem a taxa da Cielo</small></span><b>+ {brl(s.debito)}</b></div>
        <div className="kv"><span>PIX das vendas</span><b>+ {brl(s.pix)}</b></div>
        <div className="kv tot"><span>= Entra de débito + PIX<small>{s.previsto ? "dias sem fechamento: média do mesmo dia da semana no mês anterior" : "tudo pelos fechamentos lançados"}</small></span><b>{brl(s.entra)}</b></div>
        <div className="kv"><span>(−) Contas fixas pelo banco<small>Pix {brl(s.contasPix)} · boleto {brl(s.contasOutras)}, pago primeiro com o crédito e o vale que caem ({brl(s.creditoVale)})</small></span><b>− {brl(s.contas)}</b></div>
        <div className="kv"><span>(−) Compras fixas da semana<small>{antes ? "o maior entre a média da semana e a nota" : "a semana já começou: só as notas"}</small></span><b>− {brl(s.totFixas)}</b></div>
        <div className="kv tot"><span>= Limite de compras variáveis</span><b>{sinal(s.limite)}</b></div>
        <div className="kv"><span>× 80%<small>os outros 20% ficam de reserva no banco: é o caixa que a loja constrói</small></span><b>{sinal(s.podeUsar)}</b></div>
        <div className="kv"><span>(−) Variáveis já lançadas · {s.variaveis.length}</span><b>− {brl(s.totVariaveis)}</b></div>
        <div className="kv tot"><span>= Ainda pode comprar</span><b style={{ color: s.aindaPode < 0 ? "var(--bad)" : "var(--ok)" }}>{sinal(s.aindaPode)}</b></div>
        <details style={{ marginTop: 10 }}>
          <summary className="sub2" style={{ cursor: "pointer" }}>Ver dia a dia e as notas</summary>
          <div className="scroll"><table>
            <thead><tr><th>Dia</th><th className="n">Débito</th><th className="n">PIX</th><th /></tr></thead>
            <tbody>{s.dias.map((d) => (
              <tr key={d.data}><td>{dia(d.data)}</td><td className="n">{brl(d.debito)}</td><td className="n">{brl(d.pix)}</td>
                <td>{d.previsto ? <Pill tipo="p-warn">previsto</Pill> : <Pill tipo="p-ok">real</Pill>}</td></tr>
            ))}</tbody>
          </table></div>
          {!!s.fixas.length && <div className="scroll" style={{ marginTop: 8 }}><table>
            <thead><tr><th>Fixa</th><th>Vem</th><th className="n">Média</th><th className="n">Nota</th><th className="n">Conta</th></tr></thead>
            <tbody>{s.fixas.map((f) => <tr key={f.fornecedor}><td>{f.fornecedor}</td><td>{f.dias}</td><td className="n">{brl(f.plano)}</td><td className="n">{brl(f.nota)}</td><td className="n"><b>{brl(f.considerado)}</b></td></tr>)}</tbody>
          </table></div>}
          {!!s.variaveis.length && <div className="scroll" style={{ marginTop: 8 }}><table>
            <thead><tr><th>Variável</th><th>Vence</th><th className="n">Valor</th></tr></thead>
            <tbody>{s.variaveis.map((v, k) => <tr key={k}><td>{v.fornecedor}</td><td>{ddmm(v.data)}</td><td className="n">{brl(v.valor)}</td></tr>)}</tbody>
          </table></div>}
        </details>
      </div>
    </div>
  );
}

export function PedidoDeHoje({ pedido }: { pedido: PedidoHoje }) {
  return (
    <div className="card c12">
      <div className="ch"><h2>Pedido de hoje</h2><span className="sub2">boleto de 7 dias</span></div>
      <div className="cb">
        <p style={{ margin: 0 }}>Se fizer o pedido hoje, chega ~<b>{dia(pedido.chega)}</b> e o boleto vence <b>{dia(pedido.vence)}</b>:{" "}
          {pedido.cabe > 0 ? <>nesse dia cabe até <b style={{ color: "var(--ok)" }}>{brl(pedido.cabe)}</b>.</> : <b style={{ color: "var(--bad)" }}>não cabe nada nesse dia.</b>}
          {new Date(pedido.vence + "T12:00:00Z").getUTCDay() === 4 ? " Quinta é o dia mais fraco." : ""}</p>
        <p className="sub2" style={{ margin: "6px 0 0" }}>Débito + PIX previstos do dia (com a margem de segurança de cada dia da semana) − boletos que já vencem nele, × 80%. Se fizer mais de um pedido na semana, some os valores: o limite da semana vale para todos juntos.</p>
      </div>
    </div>
  );
}

export function FixasDaSemana({ fixas }: { fixas: FixaMedia[] }) {
  if (!fixas.length) return null;
  const f0 = fixas[0], tot = fixas.reduce((a, f) => a + f.semanal, 0);
  return (
    <div className="card c12">
      <div className="ch"><h2>Compras fixas da semana</h2><span className="sub2">média real de {ddmm(f0.desde)} a {ddmm(f0.ate)}</span></div>
      <div className="cb">
        <div className="scroll"><table>
          <thead><tr><th>Fornecedor</th><th>Costuma vir</th><th className="n">Notas</th><th className="n">Média por semana</th></tr></thead>
          <tbody>{fixas.map((f) => <tr key={f.nome}><td>{f.nome}</td><td>{f.dias}</td><td className="n">{f.notas}</td><td className="n">{brl(f.semanal)}</td></tr>)}
            <tr><td><b>Total</b></td><td /><td /><td className="n"><b>{brl(tot)}</b></td></tr></tbody>
        </table></div>
        <p className="sub2" style={{ margin: "8px 0 0" }}>Só as notas pagas pelo banco (boleto e Pix): o que sai em dinheiro ou sangria não entra no teto. Quando a nota da semana é lançada, ela vale no lugar da média. Todo o resto é compra variável.</p>
      </div>
    </div>
  );
}
