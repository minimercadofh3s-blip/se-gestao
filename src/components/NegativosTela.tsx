// Tela de Estoque › Itens negativos (só o desenho; os dados vêm da aba "Itens Negativos" da planilha).
import Link from "next/link";
import { Kpi, Pill } from "@/components/ui";
import { BotaoPdf } from "@/components/BotaoPdf";
import { ContarNegativo } from "@/components/ContarNegativo";
import { brl } from "@/lib/formato";
import type { ItemNegativo } from "@/lib/planilhas/lerPainel";

/** Custo do cadastro mais de 3× o preço: caixa lançada como unidade (o valor negativo fica inflado). */
export const custoErrado = (i: ItemNegativo) => i.custo != null && i.preco != null && i.preco > 0 && i.custo > 3 * i.preco;
const paraContar = (i: ItemNegativo) => /^contar|negativo de novo/i.test(i.situacao);
const ajustado = (i: ItemNegativo) => /ajustad/i.test(i.situacao);
const contado = (i: ItemNegativo) => /^contado/i.test(i.situacao);
const qtd = (v: number | null, un: string) => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 3 }) + (un ? " " + un.toLowerCase() : ""));

export const FILTROS: [string, string, (i: ItemNegativo) => boolean][] = [
  ["contar", "Para contar", paraContar],
  ["contados", "Contados (falta ajustar)", contado],
  ["custo", "Custo errado", custoErrado],
  ["ajustados", "Já ajustados", ajustado],
  ["todos", "Todos", () => true],
];

export function NegativosTela({ titulo, resumo, itens, filtro, busca }: { titulo: string; resumo: string; itens: ItemNegativo[]; filtro: string; busca: string }) {
  const f = FILTROS.find((x) => x[0] === filtro) ?? FILTROS[0];
  const b = busca.trim().toUpperCase();
  const lista = itens.filter(f[2]).filter((i) => !b || i.produto.toUpperCase().includes(b) || i.id === b || i.ean.includes(b));
  const contar = itens.filter(paraContar);
  const valorBom = contar.filter((i) => !custoErrado(i)).reduce((t, i) => t + (i.valor ?? 0), 0);
  const href = (k: string) => `/estoque/negativos?f=${k}${b ? "&q=" + encodeURIComponent(busca) : ""}`;

  return (
    <div className="grid">
      <Kpi icone="alert" rotulo="Para contar" valor={String(contar.length)} detalhe="Negativos que venderam no último mês" cor={contar.length ? "r" : "g"} />
      <Kpi icone="cash" rotulo="Valor negativo" valor={brl(valorBom)} detalhe="Pelo custo, sem os de custo errado" />
      <Kpi icone="box" rotulo="Custo errado" valor={String(itens.filter(custoErrado).length)} detalhe="Custo mais de 3× o preço" cor="y" />
      <Kpi icone="check" rotulo="Já ajustados" valor={String(itens.filter(ajustado).length)} detalhe="Contados e acertados" cor="g" />

      <div className="card c12">
        <div className="ch"><h2>Itens negativos{f[0] !== "todos" ? " · " + f[1] : ""}{b ? ` · “${busca}”` : ""}</h2><span className="sub2">{titulo.replace(/^ITENS NEGATIVOS\s*–\s*/i, "")}</span><BotaoPdf texto="Imprimir para conferir" soCartao /></div>
        <div className="cb no-print" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {FILTROS.map(([k, nome, t]) => <Link key={k} href={href(k)} className={k === f[0] ? "btn" : "btn-sec"}>{nome} ({itens.filter(t).length})</Link>)}
          <form action="/estoque/negativos" style={{ display: "flex", gap: 6, flex: "1 1 220px" }}>
            <input type="hidden" name="f" value={f[0]} />
            <input name="q" defaultValue={busca} placeholder="Procurar produto, ID ou EAN" aria-label="Procurar"
              style={{ flex: 1, minHeight: 40, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px" }} />
            <button className="btn-sec">Procurar</button>
          </form>
        </div>
        {resumo && <div className="cb no-print" style={{ paddingTop: 0 }}><p className="sub2" style={{ margin: 0 }}>{resumo}</p></div>}
        {lista.length === 0 ? <div className="cb"><p className="sub2">Nenhum produto nesta lista.</p></div> : (
          <div className="scroll"><table>
            <thead><tr><th>Produto</th><th className="n">Estoque</th><th className="n hide-s">Vendeu 30 dias</th><th className="n hide-s">Custo · preço</th><th className="hide-s">Situação</th><th className="n">Contei</th></tr></thead>
            <tbody>
              {lista.map((i) => (
                <tr key={i.id + i.produto}>
                  <td><b>{i.produto}</b><span className="s">ID {i.id}{i.ean ? " · EAN " + i.ean : ""}</span></td>
                  <td className="n" style={{ color: "var(--bad)", fontWeight: 700 }}>{qtd(i.estoque, i.un)}</td>
                  <td className="n hide-s">{qtd(i.vendido, i.un)}</td>
                  <td className="n hide-s">{i.custo == null ? "—" : brl(i.custo)} · {i.preco == null ? "—" : brl(i.preco)}{custoErrado(i) && <><br /><Pill tipo="p-warn">custo errado?</Pill></>}</td>
                  <td className="hide-s"><Pill tipo={ajustado(i) ? "p-ok" : contado(i) ? "p-warn" : paraContar(i) ? "p-bad" : "p-mute"}>{i.situacao}</Pill></td>
                  <td className="n">{ajustado(i) ? <span className="sub2">{i.contado}</span> : <ContarNegativo id={i.id} un={i.un} contado={i.contado} />}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
      <p className="sub2 c12 no-print" style={{ margin: 0 }}>A lista vem da skill de itens negativos (aba Itens Negativos da planilha Relatórios e Painel). Contou? Digite o total em “Contei” e toque em Salvar. Depois peça ao Claude “ajusta os itens contados” que a skill acerta o estoque no retaguarda.</p>
    </div>
  );
}
