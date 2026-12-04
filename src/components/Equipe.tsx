"use client";
// Funcionários: tabela da equipe com custo, data de admissão e férias já tiradas (salvas no banco de dados).
import { useActionState, type ReactNode } from "react";
import { brl } from "@/lib/formato";
import { salvarDatas, type Resposta } from "@/app/(sistema)/funcionarios/acoes";
import type { FuncionarioCompleto } from "@/lib/funcionarios";

function casa(d: string | null, hoje: string) {
  if (!d) return "sem data de admissão";
  const [a, m, dia] = d.split("-").map(Number), [ha, hm, hd] = hoje.split("-").map(Number);
  let meses = (ha - a) * 12 + hm - m;
  if (hd < dia) meses--;
  if (meses < 0) return "admissão futura";
  const y = Math.floor(meses / 12), r = meses % 12;
  return "desde " + d.split("-").reverse().join("/") + " · " + (y ? y + (y > 1 ? " anos" : " ano") : "") + (y && r ? " e " : "") + (r || !y ? r + (r === 1 ? " mês" : " meses") : "");
}

export function Equipe({ func, hoje, faltaTabela, children }: { func: FuncionarioCompleto[]; hoje: string; faltaTabela: boolean; children?: ReactNode }) {
  const [msg, salvar, salvando] = useActionState<Resposta | null, FormData>(salvarDatas, null);
  const tot = func.reduce((s, f) => s + f.total, 0);
  return (
    <>
      <form action={salvar} className="card c12">
        <div className="ch"><h2>Equipe</h2><span className="sub2">valores por mês · custo vem da planilha Custos Fixos</span></div>
        {faltaTabela && <div className="cb"><p style={{ color: "var(--bad)", fontWeight: 600, margin: 0 }}>Para guardar as datas, falta criar a tabela no Supabase (etapa 7). Até lá, as datas não ficam salvas.</p></div>}
        <div className="scroll"><table>
          <thead><tr><th>Funcionário</th><th>Admissão</th><th className="n">Férias já tiradas</th><th className="n hide-s">Salário base</th><th className="n hide-s">Horas extras</th><th className="n hide-m">Benefícios</th><th className="n hide-m">Reservas e FGTS</th><th className="n">Custo total</th></tr></thead>
          <tbody>
            {func.map((f) => (
              <tr key={f.nome}>
                <td><b>{f.nome}</b><span className="s"><span className={"pill " + (f.registrado ? "p-ok" : "p-warn")}>{f.registrado ? "Registrado" : "Sem registro"}</span> {f.domingos} domingos por mês</span></td>
                <td>
                  <input type="hidden" name="nome" value={f.nome} />
                  <input type="date" name="admissao" className="adm" defaultValue={f.admissao ?? ""} aria-label={"Data de admissão de " + f.nome} />
                  <span className="s">{casa(f.admissao, hoje)}</span>
                </td>
                <td className="n">
                  <input type="number" name="ferias" min={0} max={50} step={1} defaultValue={f.feriasTiradas} className="adm" style={{ width: 64, textAlign: "right" }} aria-label={"Períodos de férias já tirados por " + f.nome} />
                  <span className="s">períodos</span>
                </td>
                <td className="n hide-s">{brl(f.salario)}</td>
                <td className="n hide-s">{f.horasExtras ? brl(f.horasExtras) : "—"}</td>
                <td className="n hide-m">{brl(f.cesta + f.vr)}</td>
                <td className="n hide-m">{brl(f.res13 + f.resFerias + f.fgts + f.multaFgts)}</td>
                <td className="n"><b>{brl(f.total)}</b></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total da folha</td><td /><td /><td className="hide-s" /><td className="hide-s" /><td className="hide-m" /><td className="hide-m" /><td className="n">{brl(tot)}</td></tr></tfoot>
        </table></div>
        <div className="cb" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar datas"}</button>
          {msg && <span style={{ color: msg.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600 }}>{msg.texto}</span>}
          <span className="sub2">&quot;Férias já tiradas&quot; = quantos períodos de 30 dias a pessoa já tirou desde a admissão.</span>
        </div>
      </form>
      {children}
    </>
  );
}
