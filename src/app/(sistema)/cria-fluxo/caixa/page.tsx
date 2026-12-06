// Cria Fluxo › Caixa físico saiu: o dinheiro da gaveta fica em Banco › Caixa da loja.
import { redirect } from "next/navigation";

export default function Pagina() {
  redirect("/banco/caixa");
}
