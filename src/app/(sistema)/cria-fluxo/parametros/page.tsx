// Cria Fluxo › Parâmetros: saldo de abertura, meta de geração (% da venda), pró-labore orçado e reservas.
import { redirect } from "next/navigation";
import { FormParametros } from "@/components/criaFluxo/FormParametros";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { lojaAtual } from "@/lib/dados";
import { ddmmaaaa, hojeISO } from "@/lib/datas";
import { brl } from "@/lib/formato";
import { CardTopo } from "@/components/ui";

const n2 = (v: number | null) => (v == null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export default async function Parametros() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const { cfg, salvo, falta } = await configDaLoja(sessao.loja.id);
  const gestor = ["dono", "gerente"].includes(sessao.loja.papel);
  const hoje = hojeISO();
  return (
    <div className="grid">
      <div className="card c8">
        <CardTopo titulo="Parâmetros do Cria Fluxo">
          {salvo && cfg.abertura ? <span className="pill p-info">Abertura: {ddmmaaaa(cfg.abertura)} · {brl(cfg.saldoBanco ?? 0)}</span> : <span className="pill p-warn">Ainda não definidos</span>}
        </CardTopo>
        {!gestor && <p className="aviso" style={{ margin: "0 20px 14px" }}>Só o dono ou o gerente alteram os parâmetros.</p>}
        <FormParametros hoje={hoje} podeEditar={gestor && !falta} v={{
          abertura: cfg.abertura ?? "", saldoBanco: n2(cfg.saldoBanco), caixaFisico: n2(cfg.caixaFisico),
          pctMeta: (cfg.pctMeta * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }),
          prolaboreSemana: n2(cfg.prolaboreSemana), reservaMin: n2(cfg.reservaMin), reservaSeg: n2(cfg.reservaSeg),
        }} />
      </div>
      <div className="card c4">
        <CardTopo titulo="Como cada parâmetro é usado" />
        <div className="cb">
          <div className="kv"><span><b>Saldo de abertura</b><small>Ponto de partida da apuração. Também vale como saldo do Itaú naquele dia.</small></span></div>
          <div className="kv"><span><b>Meta de geração (% da venda)</b><small>Política da loja: quanto da venda do mês precisa virar caixa. Padrão 5%.</small></span></div>
          <div className="kv"><span><b>Pró-labore orçado</b><small>Retirada prevista por semana. Entra no orçamento; o que passar disso é desvio.</small></span></div>
          <div className="kv"><span><b>Reserva mínima</b><small>Abaixo dela o dia vira ponto crítico de liquidez e o simulador não recomenda retiradas.</small></span></div>
          <div className="kv"><span><b>Reserva de segurança</b><small>Alvo de saldo para cobrir um mês fraco sem atrasar títulos.</small></span></div>
        </div>
      </div>
    </div>
  );
}
