// Cria Fluxo › Meta semanal: o plano de ação escrito, desta semana e da próxima.
// Primeiro a conta (o que entra, o que sai, a meta), depois o porquê do resultado e o que fazer, em ordem.
import type { PlanoSemana } from "@/lib/criaFluxoAcao";

const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

function Semana({ titulo, p }: { titulo: string; p: PlanoSemana }) {
  return (
    <div className={"pa-sem " + p.resumo.tipo}>
      <div className="pa-cab"><b>{titulo}</b><small>{dm(p.ini)} a {dm(p.fim)}</small></div>
      <p className="pa-res">{p.resumo.texto}</p>

      <div className="pa-h">A conta da semana</div>
      <div className="pa-conta2">
        {p.conta.map((c, i) => (
          <div key={i} className={"pa-cl " + (c.sinal === "=" ? "tot " + (c.valor < 0 ? "ruim" : "bom") : c.sinal === "+" ? "ent" : "sai")}>
            <i>{c.sinal === "-" ? "−" : c.sinal}</i>
            <span>{c.rot}<small>{c.obs}</small></span>
            <b>{brl0(c.sinal === "=" ? c.valor : Math.abs(c.valor))}</b>
          </div>
        ))}
      </div>

      {p.porque && <><div className="pa-h">Por que falta</div><p className="pa-txt">{p.porque}</p></>}
      {p.acoes.length > 0 && <>
        <div className="pa-h">O que fazer, nesta ordem</div>
        <ol className="pa-passos">{p.acoes.map((a, i) => <li key={i} className="atencao">{a}</li>)}</ol>
      </>}
      {p.fecho && <p className={"pa-txt forte " + (p.aindaFalta > 0 ? "ruim" : "ok")}>{p.fecho}</p>}
      {p.folga >= 0 && <p className="pa-txt">Pode seguir o roteiro de compras como está.</p>}
      {p.aviso && <p className={"pa-aviso " + p.aviso.tipo}>{p.aviso.texto}</p>}
    </div>
  );
}

export function PlanoAcao({ atual, proxima, rotuloAtual, apelido }: { atual: PlanoSemana; proxima: PlanoSemana | null; rotuloAtual: string; apelido: string }) {
  return (
    <div className="card c12">
      <div className="ch"><h2>Plano de ação</h2><span className="sub2">A conta da semana e o que fazer para guardar a meta · refaz sozinho a cada compra, boleto e extrato lançado</span></div>
      <p className="pa-oi">Oi, {apelido}, tudo bem? {atual.folga >= 0 && (!proxima || proxima.folga >= 0) ? "As próximas semanas estão no caminho da meta. Confira a conta abaixo." : "Preparei a conta das semanas e o que fazer para guardar a meta. Vamos juntos:"}</p>
      <div className="pa-grid">
        <Semana titulo={rotuloAtual} p={atual} />
        {proxima && <Semana titulo="Próxima semana" p={proxima} />}
      </div>
    </div>
  );
}
