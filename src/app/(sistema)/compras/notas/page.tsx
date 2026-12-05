// Compras › Notas fiscais: NF-e emitidas contra a loja (XML), conferidas com Boletos e com as compras da aba SEMANA.
// É uma visão de gestão: não dá entrada em estoque (isso continua no sistema de caixa).
import Link from "next/link";
import { redirect } from "next/navigation";
import { CartaoNota, EnviarXml, type NotaCartao } from "@/components/NotasFiscais";
import { CartaoReceita, type CertTela } from "@/components/BuscaReceita";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { Kpi } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { hojeISO, somarDias } from "@/lib/datas";
import { lojaAtual } from "@/lib/dados";
import { carregarNotas, diasDesde } from "@/lib/notas";

export default async function NotasFiscais({ searchParams }: PageProps<"/compras/notas">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const sp = await searchParams;
  const ver = sp.ver === "todas" ? "todas" : "pendentes";
  const hoje = hojeISO();
  const { notas, fornecedores, erro } = await carregarNotas(sessao.loja.id, somarDias(hoje, -60));
  const cartoes: NotaCartao[] = notas.map((n) => ({
    chave: n.chave, cnpj: n.cnpj, numero: n.numero, emissao: n.emissao, emitente: n.emitente, fantasia: n.fantasia, nome: n.nome,
    valor: n.valor, parcelas: n.parcelas, itens: n.itens, formas: n.formas, situacao: n.situacao, achado: n.achado?.texto ?? null,
    dias: n.emissao ? diasDesde(n.emissao, hoje) : 0, cancelada: n.cancelada, completa: n.completa,
  }));
  const abertas = cartoes.filter((n) => !n.achado && !n.cancelada && n.situacao !== "nao_recebida");
  const naoRec = cartoes.filter((n) => n.situacao === "nao_recebida");
  const ok = cartoes.filter((n) => n.achado);
  const lista = ver === "todas" ? cartoes : abertas;
  const receita = await situacaoReceita(sessao.loja.id, ["dono", "gerente"].includes(sessao.loja.papel));

  return (
    <div className="grid">
      {erro && <div className="card c12"><div className="cb"><p style={{ color: "var(--bad)", fontWeight: 600, margin: 0 }}>{erro}</p></div></div>}
      <CartaoReceita d={receita} />
      <EnviarXml />

      <Kpi icone="list" rotulo="Notas emitidas contra a loja" valor={cartoes.length} detalhe={brl(soma(cartoes.map((n) => n.valor))) + " · últimos 60 dias"} />
      <Kpi icone="alert" rotulo="Sem lançamento" valor={abertas.length} detalhe={abertas.length ? brl(soma(abertas.map((n) => n.valor))) : "tudo conferido"} cor={abertas.some((n) => n.dias >= 2) ? "r" : abertas.length ? "y" : "g"} />
      <Kpi icone="check" rotulo="Já lançadas" valor={ok.length} detalhe="em Boletos ou na aba SEMANA" cor="g" />
      <Kpi icone="swap" rotulo="Não recebidas" valor={naoRec.length} detalhe={naoRec.length ? brl(soma(naoRec.map((n) => n.valor))) + " · confira com o fornecedor" : "nenhuma"} cor={naoRec.length ? "r" : ""} />

      <div className="card c12">
        <div className="ch" style={{ flexWrap: "wrap", gap: 8 }}>
          <h2>{ver === "todas" ? "Todas as notas" : "Notas para conferir"}</h2>
          <div className="seg">
            <Link href="/compras/notas" className={ver === "pendentes" ? "on" : ""} scroll={false}>Para conferir ({abertas.length})</Link>
            <Link href="/compras/notas?ver=todas" className={ver === "todas" ? "on" : ""} scroll={false}>Todas ({cartoes.length})</Link>
          </div>
        </div>
        <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
          {lista.map((n) => <CartaoNota key={n.chave} n={n} fornecedores={fornecedores} />)}
          {lista.length === 0 && <p className="sub2" style={{ margin: 0 }}>{cartoes.length ? "Nenhuma nota esperando conferência. 👍" : "Nenhuma nota ainda. Anexe os XML acima."}</p>}
        </div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Como funciona</h2></div>
        <div className="cb sub2" style={{ lineHeight: 1.6 }}>
          • Cada nota é conferida sozinha com <b>Boletos</b> (pelo número da nota ou pelas parcelas) e com as compras da <b>aba SEMANA</b> (pelo valor). Achou: sai da lista.<br />
          • Se a nota foi lançada por foto ou direto na planilha, o aviso some na próxima leitura das planilhas.<br />
          • <b>Não recebi</b>: a nota foi emitida contra a loja mas a mercadoria não veio. Confira com o fornecedor.<br />
          • Na primeira nota de cada fornecedor, salve o nome que você usa na planilha: o site lembra pelo CNPJ.<br />
          • Aqui é gestão: a entrada no estoque continua no sistema de caixa. Com o certificado digital, as notas chegam sozinhas da Receita (de hora em hora). Para liberar o XML completo, o site registra a “ciência da operação”: isso só avisa que a loja viu a nota, não confirma nem recusa a compra.
        </div>
      </div>
    </div>
  );
}

/** Situação do certificado e da busca na Receita (sem o arquivo: ele fica cifrado e nunca vem para a tela). */
async function situacaoReceita(lojaId: string, gestor: boolean): Promise<CertTela> {
  const supabase = await supabaseServidor();
  const [{ data: c, error }, { data: e }] = await Promise.all([
    supabase.from("certificados").select("cnpj, titular, valido_ate").eq("loja_id", lojaId).maybeSingle(),
    supabase.from("dfe_estado").select("ultima_consulta, proxima_consulta, ultimo_status").eq("loja_id", lojaId).maybeSingle(),
  ]);
  return {
    temTabela: !error, gestor,
    cert: c ? { cnpj: String(c.cnpj), titular: String(c.titular ?? ""), validoAte: String(c.valido_ate ?? ""), dias: c.valido_ate ? Math.round((Date.parse(String(c.valido_ate)) - Date.parse(hojeISO())) / 864e5) : 0 } : null,
    ultima: e?.ultima_consulta ?? null, proxima: e?.proxima_consulta ?? null, status: e?.ultimo_status ?? null,
  };
}
