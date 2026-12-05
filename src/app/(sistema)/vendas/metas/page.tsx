// Vendas › Metas: o gestor define as metas do mês (com sugestão a partir do mês anterior) e o foco do mês.
import { redirect } from "next/navigation";
import { FormMetas, type CampoMeta } from "@/components/FormMetas";
import { MesNav } from "@/components/MesNav";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { diasDoMes } from "@/lib/fluxo";
import { mesValido, nomeDoMes, somarMes } from "@/lib/meses";
import { FOCOS, INFO_META, ORDEM, mesCurto, numerosDoPeriodo, sugerirMetas, type ChaveMeta } from "@/lib/metas";
import { metasDoMes } from "@/lib/metasDados";
import { painelDaLoja } from "@/lib/planilhas/painel";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";

/** Valor para o campo do formulário (como a pessoa digitaria). */
function paraCampo(c: ChaveMeta, v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "";
  const t = INFO_META[c].tipo;
  if (t === "%") return (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (t === "n") return String(Math.round(v));
  const casas = c === "ticket" ? 2 : 0;
  return v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export default async function MetasPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const hoje = hojeISO();
  const atual = hoje.slice(0, 7);
  const mes = mesValido((await searchParams).mes, atual);
  const ant = somarMes(mes, -1);

  const [m, fech, comp, pl] = await Promise.all([
    metasDoMes(loja.id, mes),
    fechamentosDaLoja(loja.id, ant + "-01", hoje).catch(() => []),
    comparativoDaLoja(loja.cnpj).catch(() => null),
    painelDaLoja(loja.cnpj).catch(() => null),
  ]);
  const passado = numerosDoPeriodo({
    fechamentos: fech,
    comparativo: comp?.dados?.base.map((b) => ({ data: b.data, fat: b.fat, cli: b.cli })) ?? null,
    margem: pl?.dados?.margem ?? null,
  }, ant + "-01", diasDoMes(ant).at(-1)!);
  const sug = sugerirMetas(passado);
  const parcial = ant === atual;

  const campos: CampoMeta[] = ORDEM.map((c) => {
    const info = INFO_META[c];
    const fmtPassado = passado[c] == null ? "sem dado" : info.tipo === "R$" ? "R$ " + paraCampo(c, passado[c]) : info.tipo === "%" ? paraCampo(c, passado[c]) + "%" : paraCampo(c, passado[c]);
    const fmtSug = sug[c] == null ? "" : info.tipo === "R$" ? "R$ " + paraCampo(c, sug[c]) : info.tipo === "%" ? paraCampo(c, sug[c]) + "%" : paraCampo(c, sug[c]);
    return {
      chave: c, nome: info.nome, explica: info.explica,
      unidade: info.tipo === "R$" ? "R$" : info.tipo === "%" ? "%" : "nº",
      passado: fmtPassado + (parcial && passado[c] != null ? " (até agora)" : ""), sugestao: fmtSug,
      valor: paraCampo(c, m.metas?.valores[c] ?? sug[c]),
    };
  });

  return (
    <div className="grid">
      <div className="c12" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <MesNav mes={mes} atual={somarMes(atual, 1)} caminho="/vendas/metas" />
        <span className="sub2">{m.metas ? "Metas já definidas: ajuste se precisar." : "Metas ainda não definidas para este mês."}</span>
      </div>
      {m.falta && (
        <div className="card c12 aviso-banco">
          <b>Falta um passo para salvar as metas</b>
          <p>A tabela de metas ainda não existe no banco de dados. <b>Como resolver:</b> no Supabase, abra <b>SQL Editor</b>, cole o conteúdo do arquivo <code>supabase/migrations/0015_metas_e_semanas.sql</code> e clique em <b>Run</b>. Depois recarregue esta página.</p>
        </div>
      )}
      <div className="c12">
        <FormMetas
          mes={mes} nomeMes={nomeDoMes(mes).split(" de ")[0].toLowerCase()} nomeAnt={mesCurto(ant)}
          foco={m.metas?.foco ?? ""} focos={FOCOS} campos={campos} podeEditar={["dono", "gerente"].includes(loja.papel)}
        />
      </div>
    </div>
  );
}
