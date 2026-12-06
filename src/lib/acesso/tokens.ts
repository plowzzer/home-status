import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Token opaco de 256 bits, seguro para cookie e para URL. */
export function gerarToken(): string {
  return randomBytes(32).toString("base64url");
}

/** O banco guarda só este hash: quem lê o banco não consegue usar a sessão nem o convite. */
export function hashDoToken(token: string, segredo: string): string {
  return createHmac("sha256", segredo).update(token).digest("hex");
}

export function iguaisEmTempoConstante(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
