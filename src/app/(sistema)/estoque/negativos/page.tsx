// Estoque › Itens negativos: produtos com estoque negativo que venderam no último mês (skill de itens negativos).
import { redirect } from "next/navigation";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { NegativosTela } from "@/components/NegativosTela";
import { lojaAtual } from "@/lib/dados";
import { itensNegativosDaLoja } from "@/lib/planilhas/painel";

export default async function Negativos({ searchParams }: PageProps<"/estoque/negativos">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const sp = await searchParams;
  const r = await itensNegativosDaLoja(sessao.loja.cnpj);
  if (!r) return <div className="grid"><div className="aviso-exemplo c12">Esta loja ainda não tem a planilha Relatórios e Painel ligada ao sistema.</div></div>;
  const quadro = <div className="card c12 no-print"><AtualizarPlanilha titulo="Aba Itens Negativos" ultima={r.lidoEm ?? null} erro={r.erro ?? null} /></div>;
  if (!r.dados) return <div className="grid">{quadro}</div>;
  return (
    <>
      <div className="grid">{quadro}</div>
      <NegativosTela titulo={r.dados.titulo} resumo={r.dados.resumo} itens={r.dados.itens}
        filtro={typeof sp.f === "string" ? sp.f : "contar"} busca={typeof sp.q === "string" ? sp.q : ""} />
    </>
  );
}
