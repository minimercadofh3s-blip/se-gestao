// Estoque › Balanço › PDF: toda a contagem numa folha deitada (A4 horizontal).
// Dois jeitos: cada contagem separada por setor, ou o total por produto (o que vai para o sistema).
import { redirect } from "next/navigation";
import { lojaAtual } from "@/lib/dados";
import { logoDaLoja } from "@/lib/logos";
import { juntarPorProduto, lerBalanco, planilhaDoBalanco, SETORES_BALANCO, type Contado } from "@/lib/planilhas/balanco";
import { PdfBalancoTela } from "@/components/PdfBalancoTela";

export const dynamic = "force-dynamic";

export default async function PdfBalanco({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p) return <div className="aviso-exemplo">Esta loja ainda não tem planilha de balanço ligada ao sistema.</div>;
  const sp = await searchParams;
  const modo = sp.modo === "produto" ? "produto" : "setor";
  const setor = typeof sp.setor === "string" && SETORES_BALANCO.includes(sp.setor) ? sp.setor : "";
  let itens: Contado[] = [], erro: string | null = null;
  try { itens = await lerBalanco(p.id); } catch (e) { erro = e instanceof Error ? e.message : "erro ao ler a planilha"; }
  const nomes: Record<string, string> = {};
  for (const c of itens) if (c.codigo && c.produto) nomes[c.codigo] = c.produto;
  const lista = itens.map((c) => ({ ...c, produto: c.produto || nomes[c.codigo] || "" })).filter((c) => !setor || c.setor === setor);
  const grupos = SETORES_BALANCO.map((s) => ({ setor: s, linhas: lista.filter((c) => c.setor === s) })).filter((g) => g.linhas.length);
  return (
    <PdfBalancoTela modo={modo} setor={setor} setores={SETORES_BALANCO} titulo={p.titulo} erro={erro}
      grupos={grupos} totais={juntarPorProduto(lista)} linhas={lista.length} loja={sessao.loja.nome} logo={logoDaLoja(sessao.loja.cnpj)} />
  );
}
