import type { NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/middleware";

export function middleware(request: NextRequest) {
  return atualizarSessao(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw\\.js|offline\\.html|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
