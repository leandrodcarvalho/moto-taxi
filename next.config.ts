import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A única imagem já é um .webp leve; dispensa o serviço de otimização da Cloudflare.
  images: { unoptimized: true },
};

export default nextConfig;
