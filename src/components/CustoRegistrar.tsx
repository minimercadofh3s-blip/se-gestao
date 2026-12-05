// Quanto custaria registrar quem está sem registro, comparado com o risco de não registrar (estimativa).
import { brl } from "@/lib/formato";
import { ddmmaaaa } from "@/lib/datas";
import { calcularRescisao } from "@/lib/rescisao";
import { custoDeRegistrar } from "@/lib/trabalhista";
import type { FuncionarioCompleto } from "@/lib/funcionarios";

export function CustoRegistrar({ pessoas, hoje, mediaHE }: { pessoas: FuncionarioCompleto[]; hoje: string; mediaHE: Map<string, number> }) {
  const sem = pessoas.filter((p) => !p.registrado);
  if (!sem.length) return null;
  return (
    <div className="card c12">
      <div className="ch"><h2>Custo de registrar × risco de não registrar</h2><span className="sub2">quem está sem registro hoje</span></div>
      <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
        {sem.map((p) => {
          const he = mediaHE.get(p.nome) ?? p.horasExtras;
          const c = custoDeRegistrar(p.salario, he);
          const r = p.admissao ? calcularRescisao({ pessoa: { nome: p.nome, registrado: false, salario: p.salario, horasExtras: he, admissao: p.admissao, feriasTiradas: p.feriasTiradas }, saida: hoje, tipo: "sem_justa_causa", aviso: "indenizado", adiantado13: 0 }) : null;
          return (
            <div key={p.nome} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 14 }}>
              <b style={{ fontSize: 15 }}>{p.nome.split(" ")[0]}</b>
              <div className="sub2" style={{ marginBottom: 6 }}>{p.admissao ? "na loja desde " + ddmmaaaa(p.admissao) : "sem data de admissão"}</div>
              <div className="kv"><span>A mais por mês, se registrar</span><b>{brl(c.fgtsMes)}</b></div>
              <div className="kv"><span>A mais por ano</span><span>{brl(c.fgtsAno)}</span></div>
              <div className="kv"><span>INSS descontado da pessoa</span><span>{brl(c.inssFuncionario)}/mês</span></div>
              <div className="kv tot"><span>Risco hoje (FGTS + multa de 40%)</span><b style={{ color: "var(--bad)" }}>{r?.riscoSemRegistro != null ? brl(r.riscoSemRegistro) : "—"}</b></div>
              {r && <div className="sub2" style={{ marginTop: 6 }}>Além disso, numa demissão hoje a rescisão daria cerca de {brl(r.total)}: esse valor é devido com ou sem registro (já está nas reservas).</div>}
            </div>
          );
        })}
      </div>
      <div className="cb sub2" style={{ paddingTop: 0, lineHeight: 1.6 }}>
        Registrar custa basicamente o <b>FGTS de 8%</b> (sobre salário, 13º e férias): no Simples Nacional (comércio), o INSS da empresa já vem dentro do DAS.
        O INSS da pessoa é descontado do salário dela, então o líquido que ela recebe diminui, a não ser que a loja aumente o salário para compensar.
        O risco cresce a cada mês: sem registro, a pessoa pode cobrar na Justiça o FGTS de todo o período, a multa e multas por falta de registro.
        Estimativa para decidir: confirme com o contador antes de registrar.
      </div>
    </div>
  );
}
