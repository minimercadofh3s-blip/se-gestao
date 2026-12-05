// Tela do Painel (só o desenho). Os dados vêm prontos de src/app/(sistema)/page.tsx (montarPainel).
import Link from "next/link";
import { SaldoBanco } from "@/components/SaldoBanco";
import { Indicador } from "./Indicador";
import { Colunas, LinhaSaldo, MiniGrafico } from "./Graficos";
import { Atencao, type ItemAtencao } from "./Atencao";
import { brl } from "@/lib/formato";
import type { montarPainel } from "@/lib/painelHome";

const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function dataPorExtenso(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  const t = `${DIAS_SEMANA[d.getUTCDay()]}, ${iso.slice(8, 10)} de ${MESES[d.getUTCMonth()]} de ${iso.slice(0, 4)}`;
  return t[0].toUpperCase() + t.slice(1);
}

export function PainelTela({ nome, hoje, hora, saudacao, p, itens, saldo, conta }: {
  nome: string; hoje: string; hora: string; saudacao: string;
  p: ReturnType<typeof montarPainel>; itens: ItemAtencao[];
  saldo: { rotulo: string; valor: string; velho: boolean } | null; conta: string;
}) {
  const [vOntem, vMes, ...vendas] = p.vendas;
  const totFormas = p.formas.reduce((s, f) => s + f.valor, 0);
  const destaque = (d: typeof vOntem) => (
    <div className="hero-k">
      <Link className="hero-rot" href={d.href}>{d.rotulo} ›</Link>
      {d.falta ? <div className="hero-falta">{d.falta.texto} {d.falta.link && <Link href={d.falta.link.href}>{d.falta.link.texto} ›</Link>}</div> : (
        <>
          <div className="hero-v">{d.valor}</div>
          <div className="hero-d">
            {d.delta && <span className={"hero-delta " + (d.delta.bom === false ? "ruim" : "")}>{d.delta.sobe ? "▲" : "▼"} {d.delta.texto}</span>}
            {d.nota && <span>{d.nota.texto}</span>}
          </div>
        </>
      )}
      {d.mini && <MiniGrafico {...d.mini} tipo="linha" altura={54} claro />}
    </div>
  );

  return (
    <div className="grid painel">
      <section className="card c12 hero" aria-label="Venda">
        <div className="hero-topo">
          <div>
            <p className="hero-oi">{saudacao} 👋</p>
            <h1>Painel · {nome}</h1>
            <p className="hero-data">{dataPorExtenso(hoje)} · atualizado às {hora}</p>
          </div>
        </div>
        <div className="hero-ks">
          {destaque(vOntem)}
          {destaque(vMes)}
        </div>
      </section>

      <h2 className="painel-sec c12">Vendas e margem</h2>
      {vendas.map((d) => <Indicador key={d.rotulo} {...d} largura="c3" />)}

      <h2 className="painel-sec c12">Dinheiro e contas</h2>
      <SaldoBanco rotulo={saldo?.rotulo ?? "Saldo Itaú"} valor={saldo?.valor ?? "Não informado"} conta={conta} hoje={hoje} velho={saldo?.velho} />
      {p.financeiro.map((d) => <Indicador key={d.rotulo} {...d} />)}

      <div className="card c8">
        <div className="ch"><h2>Venda dos últimos 14 dias</h2><span className="sub2">média {brl(p.mediaDia)}/dia</span></div>
        <div className="legenda"><span><i className="lg-col" />venda do dia</span><span><i className="lg-ref" />mesmo dia da semana anterior</span></div>
        <Colunas colunas={p.colunas} titulo="Venda por dia nos últimos 14 dias" altura={210} />
      </div>
      <div className="card c4">
        <div className="ch"><h2>Formas de pagamento</h2><span className="sub2">no mês</span></div>
        <div className="formas">
          {p.formas.length ? p.formas.map((f) => (
            <div key={f.nome} className="forma">
              <div className="forma-t"><span>{f.nome}</span><b>{brl(f.valor)}</b></div>
              <div className="forma-b"><i style={{ width: (f.valor / p.formas[0].valor) * 100 + "%" }} /><span>{Math.round((f.valor / totFormas) * 100)}%</span></div>
            </div>
          )) : <p className="sub2">Sem fechamentos no mês.</p>}
        </div>
      </div>

      <div className="card c4">
        <div className="ch"><h2>Saldo previsto do banco</h2><Link className="sub2" href="/banco/previsao">dia a dia ›</Link></div>
        <LinhaSaldo pontos={p.pontos} titulo="Saldo previsto do banco nos próximos dias" altura={190} />
      </div>
      <div className="card c4">
        <div className="ch"><h2>Pagamentos da semana</h2><span className="sub2">{brl(p.totalPag)}</span></div>
        <Colunas colunas={p.pagamentos} titulo="Boletos a pagar por dia" altura={190} rotularTodas />
      </div>
      <div className="card c4">
        <div className="ch"><h2>Pendências</h2><span className="sub2">{itens.length ? (itens.length === 1 ? "1 item" : itens.length + " itens") : "tudo em dia"}</span></div>
        <Atencao itens={itens} max={5} />
      </div>
    </div>
  );
}
