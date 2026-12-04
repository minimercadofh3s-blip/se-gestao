import "server-only";
// Ajuda das páginas de DRE, custos e funcionários: carrega os dados e mostra o quadro de leitura.
import { redirect } from "next/navigation";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { lojaAtual } from "@/lib/dados";
import { dreDaLoja, type DadosDre } from "./dre";

export async function carregarDre(): Promise<{ dados: DadosDre | null; quadro: React.ReactNode; papel: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const r = await dreDaLoja(sessao.loja.cnpj);
  const papel = sessao.loja.papel;
  if (!r) return { dados: null, papel, quadro: <div className="aviso-exemplo">Esta loja ainda não tem as planilhas de DRE e custos ligadas ao sistema.</div> };
  return { dados: r.dados ?? null, papel, quadro: <div className="card c12"><AtualizarPlanilha titulo="Planilhas DRE e Custos Fixos" ultima={r.lidoEm ?? null} erro={r.erro ?? null} /></div> };
}
