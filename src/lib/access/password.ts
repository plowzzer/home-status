import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 2 ** 15;
const R = 8;
const P = 1;
const SIZE = 64;
const MAXMEM = 128 * N * R * 2; // folga sobre os 32 MB que o scrypt usa com N=2^15

function derive(password: string, salt: Buffer, n = N, r = R, p = P): Promise<Buffer> {
  return new Promise((ok, failure) =>
    scrypt(password.normalize("NFKC"), salt, SIZE, { N: n, r, p, maxmem: MAXMEM }, (e, key) =>
      e ? failure(e) : ok(key),
    ),
  );
}

/** Formato guardado: scrypt$N$r$p$salt$hash (base64). Os parâmetros ficam junto para poder subir o custo depois. */
export async function generateHash(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, "base64");
  if (!expected.length || !Number(n) || !Number(r) || !Number(p)) return false;
  try {
    const obtained = await derive(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p));
    return obtained.length === expected.length && timingSafeEqual(obtained, expected);
  } catch {
    return false;
  }
}

/** Devolve a mensagem de erro ou null se a senha serve. */
export function validatePassword(password: string, email: string): string | null {
  if (password.length < 10) return "A senha precisa ter pelo menos 10 caracteres.";
  if (password.length > 200) return "A senha pode ter no máximo 200 caracteres.";
  if (password.trim().toLowerCase() === email.trim().toLowerCase()) return "A senha não pode ser igual ao e-mail.";
  return null;
}
