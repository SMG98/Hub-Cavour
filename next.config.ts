import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  poweredByHeader: false,
  // Em `npm run dev`, o Next só libera seus scripts para "localhost". Para abrir o Hub de outro computador
  // ou celular da mesma rede (ex.: http://192.168.100.111:3000), os endereços da rede local precisam estar aqui.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
};

export default nextConfig;
