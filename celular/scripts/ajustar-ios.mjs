// Roda depois do "cap sync". O plugin de notificações (@capacitor-firebase/messaging)
// fica numa pasta chamada "messaging", e o Xcode confunde esse nome com pacotes do Firebase
// (problema conhecido: github.com/capawesome-team/capacitor-firebase/issues/959).
// Aqui o plugin passa a ser lido por um atalho com nome único.
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const atalho = join(raiz, ".spm", "CapacitorFirebaseMessaging");
const pacote = join(raiz, "ios", "App", "CapApp-SPM", "Package.swift");

if (!existsSync(atalho)) {
  mkdirSync(dirname(atalho), { recursive: true });
  symlinkSync("../node_modules/@capacitor-firebase/messaging", atalho);
}

const antes = readFileSync(pacote, "utf8");
const depois = antes.replace(
  "../../../node_modules/@capacitor-firebase/messaging",
  "../../../.spm/CapacitorFirebaseMessaging",
);
if (depois !== antes) writeFileSync(pacote, depois);
console.log("iOS: plugin de notificações ajustado.");
