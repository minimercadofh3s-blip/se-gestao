// Estoque › Balanço: contagem da loja inteira. Cada contagem vai para a planilha do balanço (aba Contagem);
// depois as quantidades são passadas para o sistema de caixa e estoque.
import { redirect } from "next/navigation";
import { Kpi } from "@/components/ui";
import { lojaAtual } from "@/lib/dados";
import { lerBalanco, planilhaDoBalanco, SETORES_BALANCO, UNIDADES_BALANCO, type Contado } from "@/lib/planilhas/balanco";
import { BalancoContagem } from "@/components/BalancoContagem";
import { BalancoLinhas } from "@/components/BalancoLinhas";

export const dynamic = "force-dynamic";
const q = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export default async function Balanco() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p) return <div className="aviso-exemplo">Esta loja ainda não tem planilha de balanço ligada ao sistema.</div>;
  let itens: Contado[] = [], erro: string | null = null;
  try { itens = await lerBalanco(p.id); } catch (e) { erro = e instanceof Error ? e.message : "erro ao ler a planilha"; }

  // Nome já anotado para cada código (para preencher sozinho quando contar o mesmo produto em outro lugar)
  const nomes: Record<string, string> = {};
  for (const c of itens) if (c.codigo && c.produto) nomes[c.codigo] = c.produto;
  const produtos = new Set(itens.map((c) => c.codigo || c.produto.toUpperCase())).size;
  const porSetor = SETORES_BALANCO.map((s) => [s, itens.filter((c) => c.setor === s).length] as const).filter(([, n]) => n);
  const lancados = itens.filter((c) => c.lancado).length;
  const ultimas = [...itens].reverse().slice(0, 30).map((c) => ({ linha: c.linha, data: c.data, setor: c.setor, codigo: c.codigo, produto: c.produto || nomes[c.codigo] || "", qtd: q(c.qtd), un: c.un, quem: c.quem }));

  return (
    <div className="grid">
      <BalancoContagem setores={SETORES_BALANCO} unidades={UNIDADES_BALANCO} nomes={nomes} />

      <Kpi icone="list" rotulo="Linhas contadas" valor={String(itens.length)} detalhe={porSetor.length ? porSetor.map(([s, n]) => `${s} ${n}`).join(" · ") : "nenhuma ainda"} />
      <Kpi icone="box" rotulo="Produtos diferentes" valor={String(produtos)} detalhe="O mesmo produto em 2 lugares conta 1 vez" />
      <Kpi icone="check" rotulo="Passados para o sistema" valor={String(lancados)} detalhe={itens.length ? `faltam ${itens.length - lancados}` : "—"} cor={lancados && lancados === itens.length ? "g" : ""} />

      <div className="card c12">
        <div className="ch"><h2>Últimas contagens</h2>
          <a className="sub2" href={`https://docs.google.com/spreadsheets/d/${p.id}/edit`} target="_blank" rel="noreferrer">Abrir a planilha {p.titulo}</a>
        </div>
        {erro ? <p className="bal-msg erro" style={{ margin: "0 18px 16px" }}>{erro}</p> : <BalancoLinhas linhas={ultimas} />}
      </div>
    </div>
  );
}
