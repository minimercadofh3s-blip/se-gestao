import type { NextConfig } from "next";

// Sem "Cache Components": no SE Gestão cada usuário vê os dados da própria loja,
// então as páginas com dados são sempre montadas na hora, para quem está logado.
const nextConfig: NextConfig = {
  // Holerites e guias em PDF são enviados pelo formulário (até 4 MB por envio; a Vercel aceita até 4,5 MB).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
