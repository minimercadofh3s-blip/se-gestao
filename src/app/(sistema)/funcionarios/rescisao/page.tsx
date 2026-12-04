// Funcionários › Rescisão e provisão: quanto custaria demitir cada um hoje e simulador de rescisão.
import { SimuladorRescisao } from "@/components/SimuladorRescisao";
import { SoGestor } from "@/components/SoGestor";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { ddmmaaaa, hojeISO } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { calcularRescisao, type Pessoa } from "@/lib/rescisao";

export default async function Rescisao() {
  const { dados, quadro, permitido, pessoas } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;
  const hoje = hojeISO();
  const comData: Pessoa[] = pessoas.filter((p) => p.admissao).map((p) => ({ nome: p.nome, registrado: p.registrado, salario: p.salario, horasExtras: p.horasExtras, admissao: p.admissao!, feriasTiradas: p.feriasTiradas }));
  const prov = comData.map((p) => ({ p, r: calcularRescisao({ pessoa: p, saida: hoje, tipo: "sem_justa_causa", aviso: "indenizado", adiantado13: 0 }) }));
  const total = soma(prov.map((x) => x.r.custoTotal));
  const risco = soma(prov.map((x) => x.r.riscoSemRegistro ?? 0));
  const semData = pessoas.filter((p) => !p.admissao);

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="wallet" rotulo="Provisão de demissão" valor={brl(total)} detalhe="se todos saíssem hoje, sem justa causa" />
      <Kpi icone="chart" rotulo="Guardar por mês" valor={brl(comData.length ? total / 12 : 0)} detalhe="para juntar a provisão em 1 ano" />
      <Kpi icone="alert" rotulo="Risco sem registro" valor={brl(risco)} detalhe="FGTS + multa não depositados (estimativa)" cor={risco ? "r" : "g"} />
      <Kpi icone="users" rotulo="Sem data de admissão" valor={String(semData.length)} detalhe={semData.map((p) => p.nome.split(" ")[0]).join(", ") || "todos com data"} />

      <div className="card c12">
        <div className="ch"><h2>Simular rescisão</h2><span className="sub2">escolha a pessoa e a data · ex.: demitir em 02/01/2027</span></div>
        <SimuladorRescisao pessoas={comData} hoje={hoje} />
      </div>

      <div className="card c12">
        <div className="ch"><h2>Provisão: quanto custa demitir hoje ({ddmmaaaa(hoje)})</h2><span className="sub2">sem justa causa, aviso indenizado</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Funcionário</th><th className="n hide-s">Aviso</th><th className="n hide-s">13º + férias</th><th className="n">Ao funcionário</th><th className="n hide-m">Multa FGTS</th><th className="n">Custo total</th></tr></thead>
          <tbody>
            {prov.map(({ p, r }) => {
              const v = (re: RegExp) => soma(r.verbas.filter((x) => re.test(x.nome)).map((x) => x.valor));
              return (
                <tr key={p.nome}>
                  <td><b>{p.nome}</b><span className="s">{r.anos} {r.anos === 1 ? "ano" : "anos"} de casa · {p.registrado ? "registrado" : "sem registro"}</span></td>
                  <td className="n hide-s">{brl(v(/aviso/i))}<span className="s">{r.diasAviso} dias</span></td>
                  <td className="n hide-s">{brl(v(/13º|férias/i))}</td>
                  <td className="n">{brl(r.total)}</td>
                  <td className="n hide-m">{r.fgts ? brl(r.fgts.multa) : <Pill tipo="p-warn">sem FGTS</Pill>}</td>
                  <td className="n"><b>{brl(r.custoTotal)}</b></td>
                </tr>
              );
            })}
            {semData.map((p) => <tr key={p.nome}><td><b>{p.nome}</b><span className="s">Informe a admissão na aba Equipe</span></td><td className="hide-s" /><td className="hide-s" /><td /><td className="hide-m" /><td className="n"><Pill tipo="p-mute">sem data</Pill></td></tr>)}
          </tbody>
          <tfoot><tr><td>Total</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(soma(prov.map((x) => x.r.total)))}</td><td className="hide-m" /><td className="n">{brl(total)}</td></tr></tfoot>
        </table></div>
        <div className="cb"><p className="sub2" style={{ margin: 0 }}>Estimativa em valores brutos, para planejar. Antes de demitir alguém, confira os valores com o contador.</p></div>
      </div>
    </div>
  );
}
