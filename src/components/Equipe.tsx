"use client";
// Funcionários: tabela da equipe com data de admissão, tempo de casa, férias e 13º proporcional.
// Nesta versão a data escolhida fica só na tela; ela passa a ser salva quando o banco de dados for ligado.
import { useState, type ReactNode } from "react";
import { brl } from "@/lib/formato";
import { func, HOJE_DATA } from "@/lib/dados-exemplo";

const pd = (d: string) => { const [y, m, dia] = d.split("-").map(Number); return new Date(y, m - 1, dia); };

function casa(d?: string) {
  if (!d) return "sem data de admissão";
  const a = pd(d);
  let m = (HOJE_DATA.getFullYear() - a.getFullYear()) * 12 + HOJE_DATA.getMonth() - a.getMonth();
  if (HOJE_DATA.getDate() < a.getDate()) m--;
  if (m < 0) return "admissão futura";
  const y = Math.floor(m / 12), r = m % 12;
  return "desde " + a.toLocaleDateString("pt-BR") + " · " + (y ? y + (y > 1 ? " anos" : " ano") : "") + (y && r ? " e " : "") + (r || !y ? r + (r === 1 ? " mês" : " meses") : "");
}
function ferias(d: string) {
  const n = pd(d);
  while (n <= HOJE_DATA) n.setFullYear(n.getFullYear() + 1);
  return n.toLocaleDateString("pt-BR");
}
/** 13º proporcional de 2026: 1/12 do salário por mês com 15 dias ou mais trabalhados. */
function decimo(d: string, sal: number) {
  const a = pd(d);
  let m = 0;
  for (let k = 0; k < 12; k++) {
    const ini = new Date(2026, k, 1), fim = new Date(2026, k + 1, 0);
    if (a > fim) continue;
    const dias = a <= ini ? fim.getDate() : fim.getDate() - a.getDate() + 1;
    if (dias >= 15) m++;
  }
  return (sal * m) / 12;
}

export function Equipe({ children }: { children?: ReactNode }) {
  const [adm, setAdm] = useState<Record<number, string>>({});
  const tot = func.reduce((s, f) => s + f[12], 0);
  return (
    <>
      <div className="card c12">
        <div className="ch"><h2>Equipe</h2><span className="sub2">valores por mês</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Funcionário</th><th className="hide-s">Função / horário</th><th className="hide-s">Registro</th><th>Admissão</th><th className="n hide-s">Salário base</th><th className="n hide-s">Horas extras</th><th className="n hide-m">Benefícios</th><th className="n hide-m">Reservas e FGTS</th><th className="n">Custo total</th></tr></thead>
          <tbody>
            {func.map((f, i) => (
              <tr key={i}>
                <td><b>{f[0]}</b><span className="s">{f[3] ? "Registrado" : "Sem registro"} · {f[7]} domingos por mês</span></td>
                <td className="hide-s">{f[1]}<span className="s">{f[2]}</span></td>
                <td className="hide-s"><span className={"pill " + (f[3] ? "p-ok" : "p-warn")}>{f[3] ? "Registrado" : "Sem registro"}</span></td>
                <td>
                  <input type="date" className="adm" value={adm[i] || ""} aria-label={"Data de admissão de " + f[0]} onChange={(e) => setAdm({ ...adm, [i]: e.target.value })} />
                  <span className="s">{casa(adm[i])}</span>
                </td>
                <td className="n hide-s">{brl(f[4])}</td>
                <td className="n hide-s">{f[5] ? brl(f[5]) : "—"}</td>
                <td className="n hide-m">{brl(f[6] + f[8])}</td>
                <td className="n hide-m">{brl(f[9] + f[10] + f[11])}</td>
                <td className="n"><b>{brl(f[12])}</b></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total da folha</td><td className="hide-s" /><td className="hide-s" /><td /><td className="hide-s" /><td className="hide-s" /><td className="hide-m" /><td className="hide-m" /><td className="n">{brl(tot)}</td></tr></tfoot>
        </table></div>
      </div>
      {children}
      <div className="card c6">
        <div className="ch"><h2>Tempo de casa, férias e 13º</h2><span className="sub2">{Object.values(adm).filter(Boolean).length} de {func.length} com admissão</span></div>
        <div className="scroll"><table><tbody>
          {func.map((f, i) => {
            const d = adm[i];
            if (!d) return <tr key={i}><td><b>{f[0]}</b><span className="s">Informe a data de admissão na tabela acima</span></td><td className="n"><span className="pill p-mute">falta</span></td></tr>;
            return <tr key={i}><td><b>{f[0]}</b><span className="s">{casa(d)} · próximo período de férias em {ferias(d)}</span></td><td className="n">{brl(decimo(d, f[4]))}<span className="s">13º proporcional 2026</span></td></tr>;
          })}
        </tbody></table></div>
        <p style={{ color: "var(--mute)", fontSize: 12.5, margin: "10px 20px 16px" }}>Por enquanto a data fica só nesta tela. Ela passa a ser salva quando o sistema for ligado ao banco de dados.</p>
      </div>
    </>
  );
}
