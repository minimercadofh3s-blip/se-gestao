// Estoque › Estoque parado (aba "Estoque Parado (3 meses)" da planilha Relatórios e Painel).
import Link from "next/link";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { carregarPainel } from "@/lib/planilhas/painelPagina";
import { BotaoPdf } from "@/components/BotaoPdf";

const FILTROS: [string, string, (s: string) => boolean][] = [
  ["todos", "Todos", () => true],
  ["nada", "Não vendeu nada", (s) => /n[ãa]o vendeu nada/i.test(s)],
  ["duplicado", "Conferir duplicado", (s) => /duplicad/i.test(s)],
  ["pouco", "Vendeu pouco", (s) => /vendeu pouco/i.test(s)],
];

export default async function Estoque({ searchParams }: PageProps<"/estoque">) {
  const { dados, quadro } = await carregarPainel();
  if (!dados) return <div className="grid">{quadro}</div>;
  const { itens, resumo, titulo: tituloAba } = dados.parado;
  const filtro = (await searchParams).f;
  const f = FILTROS.find((x) => x[0] === filtro) ?? FILTROS[0];
  const lista = itens.filter((i) => f[2](i.situacao));
  const conta = (k: string) => itens.filter((i) => FILTROS.find((x) => x[0] === k)![2](i.situacao));

  return (
    <>
      <div className="grid">
        {quadro}
        <Kpi icone="box" rotulo="Produtos parados" valor={String(itens.length)} detalhe={brl(soma(itens.map((i) => i.valorComprado ?? 0))) + " em compras"} />
        <Kpi icone="alert" rotulo="Não vendeu nada" valor={String(conta("nada").length + conta("duplicado").length)} detalhe={brl(soma([...conta("nada"), ...conta("duplicado")].map((i) => i.valorComprado ?? 0)))} cor="r" />
        <Kpi icone="list" rotulo="Conferir duplicado" valor={String(conta("duplicado").length)} detalhe={brl(soma(conta("duplicado").map((i) => i.valorComprado ?? 0)))} cor="y" />
        <Kpi icone="chart" rotulo="Vendeu de 1 a 9" valor={String(conta("pouco").length)} detalhe={brl(soma(conta("pouco").map((i) => i.valorComprado ?? 0)))} />
        <div className="card c12">
          <div className="ch"><h2>Estoque parado (3 meses){f[0] !== "todos" ? " · " + f[1] : ""}</h2><span className="sub2">{tituloAba}</span><BotaoPdf texto="Imprimir para conferir" soCartao /></div>
          {resumo && <div className="cb"><p className="sub2">{resumo}</p></div>}
          <div className="cb no-print" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {FILTROS.map(([k, nome]) => (
              <Link key={k} href={k === "todos" ? "/estoque" : `/estoque?f=${k}`} className={k === f[0] ? "btn" : "btn-sec"}>{nome}</Link>
            ))}
          </div>
          <div className="scroll"><table>
            <thead><tr><th>Produto</th><th className="n">Comprado</th><th className="n">Vendido</th><th className="n hide-s">Estoque</th><th className="hide-m">Último fornecedor</th><th>Situação</th><th className="so-print">Contei</th></tr></thead>
            <tbody>
              {lista.map((i) => (
                <tr key={i.id + i.produto}>
                  <td><b>{i.produto}</b><span className="s">ID {i.id}{i.categoria ? " · " + i.categoria : ""}{i.parecido ? " · parecido: " + i.parecido : ""}</span></td>
                  <td className="n">{brl(i.valorComprado ?? 0)}<span className="s">{(i.qtdComprada ?? 0).toLocaleString("pt-BR")} {i.un} · {i.entradas} entradas</span></td>
                  <td className="n">{(i.qtdVendida ?? 0).toLocaleString("pt-BR")} un<span className="s">{brl(i.valorVendido ?? 0)}</span></td>
                  <td className="n hide-s">{i.estoque == null ? "—" : i.estoque.toLocaleString("pt-BR")}{i.preco != null && <span className="s">Preço {brl(i.preco)}</span>}</td>
                  <td className="hide-m">{i.fornecedor}</td>
                  <td><Pill tipo={/duplicad/i.test(i.situacao) ? "p-warn" : /nada/i.test(i.situacao) ? "p-bad" : "p-mute"}>{i.situacao}</Pill></td>
                  <td className="so-print" />
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>
    </>
  );
}
