// Cria Fluxo › Meta semanal: o plano de ação escrito, desta semana e da próxima.
// Diz o que entra, o que sai, se dá para guardar a meta e, se não der, o que fazer e em que ordem.
import type { PlanoSemana } from "@/lib/criaFluxoAcao";

const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

function Semana({ titulo, p }: { titulo: string; p: PlanoSemana }) {
  const sobra = p.gera - p.habitual;
  const l = (rot: string, obs: string, v: number) => (v > 0 ? <div className="pa-ti"><span>{rot}<small>{obs}</small></span><b>{brl0(v)}</b></div> : null);
  return (
    <div className={"pa-sem " + p.resumo.tipo}>
      <div className="pa-cab"><b>{titulo}</b><small>{dm(p.ini)} a {dm(p.fim)}</small></div>
      <p className="pa-res">{p.resumo.texto}</p>
      <div className="pa-t">
        <div className="pa-tl ent">
          <div className="pa-tc"><span>Entra</span><b>{brl0(p.entra.total)}</b></div>
          {l("Débito", "cai no dia útil seguinte", p.entra.debito)}
          {l("Pix", "das vendas", p.entra.pix)}
          {l("Dinheiro", "da gaveta", p.entra.dinheiro)}
        </div>
        <div className="pa-tl sai">
          <div className="pa-tc"><span>Sai</span><b>{brl0(p.sai.total + p.habitual)}</b></div>
          {l("Boletos", p.maiores[0] ? `maior: ${p.maiores[0].descricao} ${dm(p.maiores[0].data)}` : "marcados", p.sai.boletos)}
          {l("Roteiro de compras", "a prazo, ainda não lançado", p.sai.roteiro)}
          {l("À vista", "compras no dinheiro", p.sai.avista)}
          {l("Despesas", "contas da loja", p.sai.despesas)}
          {l("Folha", "salários e 13º", p.sai.folha)}
          {l("Pix de costume", "pelo extrato, fora da agenda", p.habitual)}
        </div>
      </div>
      <div className="pa-conta">
        <span>Sobra <b>{brl0(sobra)}</b></span>
        <span>Precisa <b>{brl0(p.precisa)}</b><small>guardar {brl0(p.guardar)} + retirada {brl0(p.retirada)}</small></span>
        <span className={p.folga < 0 ? "ruim" : "bom"}>{p.folga < 0 ? "Falta" : "Folga"} <b>{brl0(Math.abs(p.folga))}</b></span>
      </div>
      <ol className="pa-passos">
        {p.passos.map((x, i) => <li key={i} className={x.tipo}>{x.texto}</li>)}
      </ol>
    </div>
  );
}

export function PlanoAcao({ atual, proxima, rotuloAtual }: { atual: PlanoSemana; proxima: PlanoSemana | null; rotuloAtual: string }) {
  return (
    <div className="card c12">
      <div className="ch"><h2>Plano de ação</h2><span className="sub2">o que fazer para guardar a meta · refaz sozinho a cada compra, boleto e extrato lançado</span></div>
      <div className="pa-grid">
        <Semana titulo={rotuloAtual} p={atual} />
        {proxima && <Semana titulo="Próxima semana" p={proxima} />}
      </div>
    </div>
  );
}
