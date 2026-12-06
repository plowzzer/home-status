import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Token opaco de 256 bits, seguro para cookie e para URL. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** O banco guarda só este hash: quem lê o banco não consegue usar a sessão nem o convite. */
export function tokenHash(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
