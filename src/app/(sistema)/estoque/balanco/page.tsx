// Estoque › Balanço: contagem da loja inteira. Cada contagem vai para a planilha do balanço (aba Contagem);
// depois as quantidades são passadas para o sistema de caixa e estoque.
import { redirect } from "next/navigation";
import { Kpi } from "@/components/ui";
import { lojaAtual } from "@/lib/dados";
import { lerBalanco, lerParaSistema, planilhaDoBalanco, type EnvioSistema, SETORES_BALANCO, UNIDADES_BALANCO, type Contado } from "@/lib/planilhas/balanco";
import { BalancoTela } from "@/components/BalancoTela";
import { BalancoEnviar } from "@/components/BalancoEnviar";

export const dynamic = "force-dynamic";

export default async function Balanco() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p) return <div className="aviso-exemplo">Esta loja ainda não tem planilha de balanço ligada ao sistema.</div>;
  let itens: Contado[] = [], erro: string | null = null;
  let envio: EnvioSistema | null = null;
  try { [itens, envio] = await Promise.all([lerBalanco(p.id), lerParaSistema(p.id).catch(() => null)]); } catch (e) { erro = e instanceof Error ? e.message : "erro ao ler a planilha"; }

  // Nome já anotado para cada código (para preencher sozinho quando contar o mesmo produto em outro lugar)
  const nomes: Record<string, string> = {};
  for (const c of itens) if (c.codigo && c.produto) nomes[c.codigo] = c.produto;
  const produtos = new Set(itens.map((c) => c.codigo || c.produto.toUpperCase())).size;
  const porSetor = SETORES_BALANCO.map((s) => [s, itens.filter((c) => c.setor === s).length] as const).filter(([, n]) => n);
  const lancados = itens.filter((c) => c.lancado).length;
  const todas = itens.map((c) => ({ linha: c.linha, data: c.data, setor: c.setor, codigo: c.codigo, produto: c.produto || nomes[c.codigo] || "", qtd: c.qtd, un: c.un, quem: c.quem, obs: c.obs }));

  return (
    <div className="grid">
      <BalancoTela todas={todas} setores={SETORES_BALANCO} unidades={UNIDADES_BALANCO} nomes={nomes} erro={erro}
        planilha={{ titulo: p.titulo, url: `https://docs.google.com/spreadsheets/d/${p.id}/edit` }}>
        <Kpi icone="list" rotulo="Linhas contadas" valor={String(itens.length)} detalhe={porSetor.length ? porSetor.map(([s, n]) => `${s} ${n}`).join(" · ") : "nenhuma ainda"} />
        <Kpi icone="box" rotulo="Produtos diferentes" valor={String(produtos)} detalhe="O mesmo produto em 2 lugares conta 1 vez" />
        <Kpi icone="check" rotulo="Passados para o sistema" valor={String(lancados)} detalhe={itens.length ? `faltam ${itens.length - lancados}` : "—"} cor={lancados && lancados === itens.length ? "g" : ""} />
      </BalancoTela>
      {!erro && <BalancoEnviar envio={envio} temContagem={itens.length > 0} url={`https://docs.google.com/spreadsheets/d/${p.id}/edit#gid=3`} />}
    </div>
  );
}
