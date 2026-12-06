// Funcionários › Férias: período aquisitivo, prazo para tirar, provisão e calculadora.
import { CalcFerias } from "@/components/CalcFerias";
import { SoGestor } from "@/components/SoGestor";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { ddmmaaaa, hojeISO, somarDias } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { anosCompletos, mesesCompletos, periodoAquisitivo, prazoFerias } from "@/lib/rescisao";

export default async function Ferias() {
  const { dados, quadro, permitido, pessoas } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;
  const hoje = hojeISO();
  const linhas = pessoas.filter((p) => p.admissao).map((p) => {
    const adm = p.admissao!;
    const rem = p.salario + p.horasExtras;
    const completos = anosCompletos(adm, hoje);
    const vencidas = Math.max(0, completos - p.feriasTiradas);
    const pa = periodoAquisitivo(adm, hoje);
    const avos = Math.min(12, mesesCompletos(pa.inicio, hoje));
    const proximo = prazoFerias(adm, p.feriasTiradas + 1);
    let st: [string, string];
    if (proximo.completa > hoje) st = completos === 0 ? ["No 1º ano", "p-mute"] : ["Em dia", "p-ok"];
    else if (proximo.limite < hoje) st = ["Passou do prazo: paga em dobro", "p-bad"];
    else if (proximo.limite <= somarDias(hoje, 90)) st = ["Tirar logo", "p-warn"];
    else st = ["Pode tirar", "p-ok"];
    const provisao = vencidas * rem * (4 / 3) + ((rem * avos) / 12) * (4 / 3);
    return { p, rem, completos, vencidas, pa, avos, proximo, st, provisao };
  });
  const semData = pessoas.filter((p) => !p.admissao);
  const total = soma(linhas.map((l) => l.provisao));

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="wallet" rotulo="Férias acumuladas (provisão)" valor={brl(total)} detalhe="Vencidas + proporcionais, com 1/3" />
      <Kpi icone="alert" rotulo="Com férias vencidas" valor={String(linhas.filter((l) => l.vencidas > 0).length)} detalhe="Período completo sem tirar" cor={linhas.some((l) => l.vencidas > 0) ? "y" : "g"} />
      <Kpi icone="cal" rotulo="Passou do prazo" valor={String(linhas.filter((l) => l.st[1] === "p-bad").length)} detalhe="Pagam em dobro" cor={linhas.some((l) => l.st[1] === "p-bad") ? "r" : "g"} />
      <Kpi icone="users" rotulo="Sem data de admissão" valor={String(semData.length)} detalhe={semData.map((p) => p.nome.split(" ")[0]).join(", ") || "todos com data"} />

      <div className="card c12">
        <div className="ch"><h2>Férias de cada um</h2><span className="sub2">A cada 12 meses de trabalho a pessoa ganha 30 dias, que precisam ser tirados nos 12 meses seguintes</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Funcionário</th><th className="hide-s">Período atual</th><th className="n">Vencidas</th><th>Próximas férias</th><th className="n hide-s">Valor de 30 dias</th><th className="n">Acumulado</th></tr></thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.p.nome}>
                <td><b>{l.p.nome}</b><span className="s">Admissão {ddmmaaaa(l.p.admissao!)} · {l.p.feriasTiradas} {l.p.feriasTiradas === 1 ? "período tirado" : "períodos tirados"}</span></td>
                <td className="hide-s">{ddmmaaaa(l.pa.inicio)} a {ddmmaaaa(l.pa.fim)}<span className="s">{l.avos}/12 acumulados</span></td>
                <td className="n">{l.vencidas}</td>
                <td><Pill tipo={l.st[1]}>{l.st[0]}</Pill><span className="s">{l.proximo.completa > hoje ? `ganha em ${ddmmaaaa(somarDias(l.proximo.completa, 1))}` : `tirar até ${ddmmaaaa(l.proximo.limite)}`}</span></td>
                <td className="n hide-s">{brl(l.rem * (4 / 3))}</td>
                <td className="n"><b>{brl(l.provisao)}</b></td>
              </tr>
            ))}
            {semData.map((p) => <tr key={p.nome}><td><b>{p.nome}</b><span className="s">Informe a admissão na aba Equipe</span></td><td className="hide-s" /><td /><td><Pill tipo="p-mute">sem data</Pill></td><td className="hide-s" /><td /></tr>)}
          </tbody>
          <tfoot><tr><td>Total</td><td className="hide-s" /><td /><td /><td className="hide-s" /><td className="n">{brl(total)}</td></tr></tfoot>
        </table></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Calcular férias</h2></div>
        <CalcFerias pessoas={pessoas.map((p) => ({ nome: p.nome, rem: p.salario + p.horasExtras }))} />
      </div>
    </div>
  );
}
