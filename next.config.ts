import type { NextConfig } from "next";

// Sem "Cache Components": no SE Gestão cada usuário vê os dados da própria loja,
// então as páginas com dados são sempre montadas na hora, para quem está logado.
const nextConfig: NextConfig = {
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
