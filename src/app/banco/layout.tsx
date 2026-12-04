// Banco: cartão da conta Itaú, resumo de hoje e as sub-abas.
import { SubAbas } from "@/components/Navegacao";
import { brl } from "@/lib/formato";
import { LOJA, SALDO, DEBITO_ONTEM, totHoje, entNov, saiNov } from "@/lib/dados-exemplo";

export default function BancoLayout({ children }: LayoutProps<"/banco">) {
  const b = LOJA.banco;
  return (
    <>
      <div className="grid">
        <div className="c8 acct">
          <div className="top1">
            <div className="bank"><div className="bm">itaú</div><div>{b.nome}<div className="ag">Ag. {b.agencia} · C/C {b.conta} · conta principal</div></div></div>
            <span className="pill" style={{ background: "rgba(255,255,255,.18)", color: "#fff" }}>Conciliado até 29/11</span>
          </div>
          <div className="bal"><small>Saldo em conta · 03/12</small><div>{brl(SALDO)}</div></div>
          <div className="mini">
            <div><small>Boletos hoje</small><b>−{brl(totHoje)}</b></div>
            <div><small>Entradas nov.</small><b>+{brl(entNov)}</b></div>
            <div><small>Saídas nov.</small><b>−{brl(saiNov)}</b></div>
          </div>
        </div>
        <div className="card c4" style={{ display: "flex", flexDirection: "column" }}>
          <div className="ch"><h2>Hoje no banco</h2><span className="sub2">sex. 04/12</span></div>
          <div className="cb" style={{ flex: 1 }}>
            <div className="kv"><span>Saldo de ontem</span><b>{brl(SALDO)}</b></div>
            <div className="kv"><span>Débito de 03/12 (cai hoje)</span><b style={{ color: "var(--ok)" }}>+{brl(DEBITO_ONTEM)}</b></div>
            <div className="kv"><span>Boletos de hoje</span><b style={{ color: "var(--bad)" }}>−{brl(totHoje)}</b></div>
            <div className="kv tot"><span>Resultado</span><b style={{ color: "var(--bad)" }}>{brl(SALDO + DEBITO_ONTEM - totHoje)}</b></div>
            <p style={{ color: "var(--mute)", fontSize: 12, margin: "6px 0 0" }}>Sem contar Pix e crédito do dia.</p>
          </div>
        </div>
      </div>
      <SubAbas abas={[
        ["/banco", "Visão geral", "grid"], ["/banco/previsao", "Previsão de saldo", "chart"], ["/banco/conciliacao", "Conciliação", "check"],
        ["/banco/agenda", "Agenda de pagamentos", "cal"], ["/banco/recebimentos", "Recebimentos", "card"], ["/banco/fluxo", "Fluxo de caixa", "swap"], ["/banco/caixa", "Caixa da loja", "cash"],
      ]} />
      {children}
    </>
  );
}
