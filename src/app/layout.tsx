import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { preferencias } from "@/lib/preferenciasServidor";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SE Gestão",
  description: "Gestão para minimercados e supermercados de bairro",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const p = await preferencias();
  return (
    <html lang="pt-BR" className={inter.variable} data-tema={p.tema} data-cor={p.cor} data-texto={p.texto}>
      <body>{children}</body>
    </html>
  );
}
