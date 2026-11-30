import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // A única imagem já é um .webp leve; dispensa o serviço de otimização da Cloudflare.
  images: { unoptimized: true },
};

export default nextConfig;

// Permite usar os recursos da Cloudflare no `npm run dev`.
initOpenNextCloudflareForDev();
