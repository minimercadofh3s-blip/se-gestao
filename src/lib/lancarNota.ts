import "server-only";
// Lança as parcelas de uma nota fiscal em Boletos (usado pelos botões da tela e pela busca na Receita).
import { supabaseServidor } from "@/lib/supabase/servidor";
import { hojeISO, proximoDiaUtil, somarDias } from "@/lib/datas";
import type { Parcela } from "@/lib/nfe";
import { mesmoFornecedor } from "@/lib/conferirNotas";

type Supa = Awaited<ReturnType<typeof supabaseServidor>>;

/** Lança as parcelas de uma nota em Boletos. Devolve quantas parcelas entraram, ou o motivo de não lançar. */
/** `vencimento`: para nota que não traz as duplicatas no XML, lança 1 boleto com o valor total nessa data. */
export async function lancarNota(supabase: Supa, lojaId: string, chave: string, vencimento?: string): Promise<{ parcelas: number } | { motivo: string }> {
  const { data: n, error } = await supabase.from("notas_fiscais").select("*").eq("loja_id", lojaId).eq("chave", chave).maybeSingle();
  if (error || !n) return { motivo: error ? error.message : "Nota não encontrada." };
  if (n.cancelada) return { motivo: "Nota cancelada pelo fornecedor." };
  const doXml = (n.parcelas ?? []) as Parcela[];
  const parcelas: Parcela[] = doXml.length ? doXml : vencimento ? [{ numero: "1", vencimento, valor: Number(n.valor) }] : [];
  if (!parcelas.length) return { motivo: "Essa nota não traz vencimento: lance em Boletos à mão." };
  const { data: nome } = await supabase.from("fornecedores_cnpj").select("nome").eq("loja_id", lojaId).eq("cnpj", n.cnpj_emitente).maybeSingle();
  const fornecedor = String(nome?.nome ?? n.fantasia ?? n.emitente).toUpperCase();
  // Já lançada? Boleto com o mesmo número de nota E do mesmo fornecedor (números curtos se repetem entre fornecedores)
  const { data: ja } = await supabase.from("boletos").select("fornecedor").eq("loja_id", lojaId).eq("documento", n.numero).limit(20);
  const conf = { chave: n.chave, numero: n.numero, emissao: "", emitente: String(n.emitente), fantasia: String(n.fantasia ?? ""), nome: nome?.nome ? String(nome.nome) : null, valor: 0, parcelas: [], situacao: "pendente" as const };
  if ((ja ?? []).some((b) => String(b.fornecedor).toUpperCase() === fornecedor || mesmoFornecedor(conf, String(b.fornecedor)))) {
    return { motivo: "Já existe boleto dessa nota em Boletos." };
  }
  // Parcela que venceu antes de hoje entra como paga (na data em que seria paga): é nota antiga, já acertada
  const hoje = hojeISO();
  const { error: e2 } = await supabase.from("boletos").insert(parcelas.map((p, i) => {
    const venceu = p.vencimento < hoje;
    return {
      loja_id: lojaId, fornecedor, documento: n.numero, vencimento: p.vencimento, valor: p.valor, forma: "Boleto",
      pago: venceu, pago_em: venceu ? proximoDiaUtil(p.vencimento) : null,
      observacao: `NF-e ${n.numero}${parcelas.length > 1 ? `, parcela ${i + 1}/${parcelas.length}` : ""} (lançada pelo ${doXml.length ? "XML" : "site, vencimento informado"}${venceu ? ", já vencida: marcada como paga" : ""})`,
    };
  }));
  if (e2) return { motivo: "Não foi possível lançar: " + e2.message };
  // Sem "Chegou" antes: nota recente chega hoje; nota antiga (mais de 7 dias) conta como chegada no dia da emissão,
  // para não cair na semana de hoje em Compras › Semana.
  if (n.situacao !== "chegou") {
    const antiga = n.emissao && String(n.emissao) < somarDias(hoje, -7);
    const quando = antiga ? `${n.emissao}T12:00:00-03:00` : new Date().toISOString();
    await supabase.from("notas_fiscais").update({ situacao: "chegou", conferida_em: quando }).eq("loja_id", lojaId).eq("chave", chave);
  }
  return { parcelas: parcelas.length };
}

