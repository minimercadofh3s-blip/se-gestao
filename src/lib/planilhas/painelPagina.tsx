import "server-only";
// Ajuda das páginas que usam a planilha Relatórios e Painel: carrega os dados e mostra o quadro de leitura.
import { redirect } from "next/navigation";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { lojaAtual } from "@/lib/dados";
import { painelDaLoja } from "./painel";
import type { Painel } from "./lerPainel";

export async function carregarPainel(): Promise<{ dados: Painel | null; quadro: React.ReactNode }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const r = await painelDaLoja(sessao.loja.cnpj);
  if (!r) return { dados: null, quadro: <div className="aviso-exemplo">Esta loja ainda não tem a planilha Relatórios e Painel ligada ao sistema.</div> };
  return { dados: r.dados ?? null, quadro: <div className="card c12"><AtualizarPlanilha titulo="Planilha Relatórios e Painel" ultima={r.lidoEm ?? null} erro={r.erro ?? null} /></div> };
}
