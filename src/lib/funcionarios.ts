import "server-only";
// Funcionários: custo (planilha Custos Fixos) + datas de admissão e férias tiradas (tabela funcionarios_datas).
import { supabaseServidor } from "@/lib/supabase/servidor";
import { carregarDre } from "@/lib/planilhas/drePagina";
import type { Funcionario } from "@/lib/planilhas/lerDre";

export type FuncionarioCompleto = Funcionario & { admissao: string | null; feriasTiradas: number };

export async function carregarEquipe() {
  const base = await carregarDre();
  const permitido = ["dono", "gerente"].includes(base.papel);
  if (!permitido || !base.dados) return { ...base, permitido, pessoas: [] as FuncionarioCompleto[], faltaTabela: false };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("funcionarios_datas").select("nome, admissao, ferias_tiradas");
  const datas = new Map((data ?? []).map((d) => [d.nome as string, d]));
  const pessoas = base.dados.equipe.pessoas.map((f) => ({
    ...f, admissao: (datas.get(f.nome)?.admissao as string | null) ?? null, feriasTiradas: Number(datas.get(f.nome)?.ferias_tiradas ?? 0),
  }));
  return { ...base, permitido, pessoas, faltaTabela: !!error };
}

