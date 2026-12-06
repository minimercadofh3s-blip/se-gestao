// Banco › Agenda de pagamentos saiu: os boletos por dia ficam na aba Boletos.
import { redirect } from "next/navigation";

export default function Pagina() {
  redirect("/boletos");
}
