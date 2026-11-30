import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// O app não usa cache incremental (ISR): todas as páginas dependem do usuário logado.
export default defineCloudflareConfig();
