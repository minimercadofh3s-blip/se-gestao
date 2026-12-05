// Banco: cartão da conta Itaú, resumo de hoje (dados reais) e as sub-abas.
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubAbas } from "@/components/Navegacao";
import { brl } from "@/lib/formato";
import { ddmm, somarDias } from "@/lib/datas";
import { fechamentosDaLoja, lojaAtual, resumoDoDia } from "@/lib/dados";
import { debitoQueCai } from "@/lib/fluxo";
import { LOJA } from "@/lib/dados-exemplo";

const SEM = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

export default async function BancoLayout({ children }: LayoutProps<"/banco">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const { hoje, saldo, abertos } = await resumoDoDia(sessao.loja.id);
  const recentes = await fechamentosDaLoja(sessao.loja.id, somarDias(hoje, -6), hoje);
  const doMes = await fechamentosDaLoja(sessao.loja.id, hoje.slice(0, 8) + "01", hoje);

  const b = LOJA.banco;
  const boletosHoje = abertos.filter((x) => x.pagarEm === hoje).reduce((s, x) => s + x.valor, 0);
  const debito = debitoQueCai(recentes, hoje);
  const vendaMes = doMes.reduce((s, f) => s + f.vendaSistema, 0);
  const resultado = (saldo?.saldo ?? 0) + debito - boletosHoje;

  return (
    <>
      <div className="grid">
        <div className="c8 acct">
          <div className="top1">
            <div className="bank"><div className="bm">itaú</div><div>{b.nome}<div className="ag">Ag. {b.agencia} · C/C {b.conta} · conta principal</div></div></div>
            {saldo && <span className="pill" style={{ background: "rgba(255,255,255,.18)", color: "#fff" }}>Saldo informado em {ddmm(saldo.data)}</span>}
          </div>
          <div className="bal"><small>Saldo em conta{saldo ? " · " + ddmm(saldo.data) : ""}</small><div>{saldo ? brl(saldo.saldo) : "não informado"}</div></div>
          <div className="mini">
            <div><small>Boletos hoje</small><b>−{brl(boletosHoje)}</b></div>
            <div><small>Débito que cai hoje</small><b>+{brl(debito)}</b></div>
            <div><small>Venda do mês</small><b>{brl(vendaMes)}</b></div>
          </div>
        </div>
        <div className="card c4" style={{ display: "flex", flexDirection: "column" }}>
          <div className="ch"><h2>Hoje no banco</h2><span className="sub2">{SEM[new Date(hoje + "T12:00:00Z").getUTCDay()]} {ddmm(hoje)}</span></div>
          <div className="cb" style={{ flex: 1 }}>
            {saldo ? (
              <>
                <div className="kv"><span>Saldo informado ({ddmm(saldo.data)})</span><b>{brl(saldo.saldo)}</b></div>
                <div className="kv"><span>Débito das vendas (cai hoje)</span><b style={{ color: "var(--ok)" }}>+{brl(debito)}</b></div>
                <div className="kv"><span>Boletos de hoje</span><b style={{ color: "var(--bad)" }}>−{brl(boletosHoje)}</b></div>
                <div className="kv tot"><span>Resultado</span><b style={{ color: resultado < 0 ? "var(--bad)" : "var(--ok)" }}>{brl(resultado)}</b></div>
                <p style={{ color: "var(--mute)", fontSize: 12, margin: "6px 0 0" }}>Sem contar Pix e crédito do dia.</p>
              </>
            ) : (
              <p className="sub2">Informe o saldo do banco no <Link href="/#saldo">Painel</Link> para ver o resultado do dia.</p>
            )}
          </div>
        </div>
      </div>
      <SubAbas abas={[
        ["/banco", "Visão geral", "grid"], ["/banco/previsao", "Previsão de saldo", "chart"], ["/banco/conciliacao", "Conciliação", "check"],
        ["/banco/agenda", "Agenda de pagamentos", "cal"], ["/banco/recebimentos", "Recebimentos", "card"], ["/vendas", "Fluxo de caixa", "swap"], ["/banco/fechamento", "Fechamento Caixa", "camera"], ["/banco/caixa", "Caixa da loja", "cash"],
      ]} />
      {children}
    </>
  );
}
