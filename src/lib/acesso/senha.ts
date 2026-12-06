import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 2 ** 15;
const R = 8;
const P = 1;
const TAMANHO = 64;
const MAXMEM = 128 * N * R * 2; // folga sobre os 32 MB que o scrypt usa com N=2^15

function derivar(senha: string, sal: Buffer, n = N, r = R, p = P): Promise<Buffer> {
  return new Promise((ok, falha) =>
    scrypt(senha.normalize("NFKC"), sal, TAMANHO, { N: n, r, p, maxmem: MAXMEM }, (e, chave) =>
      e ? falha(e) : ok(chave),
    ),
  );
}

/** Formato guardado: scrypt$N$r$p$sal$hash (base64). Os parâmetros ficam junto para poder subir o custo depois. */
export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal);
  return ["scrypt", N, R, P, sal.toString("base64"), chave.toString("base64")].join("$");
}

export async function verificarSenha(senha: string, guardado: string): Promise<boolean> {
  const partes = guardado.split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [, n, r, p, sal, hash] = partes;
  const esperado = Buffer.from(hash, "base64");
  if (!esperado.length || !Number(n) || !Number(r) || !Number(p)) return false;
  try {
    const obtido = await derivar(senha, Buffer.from(sal, "base64"), Number(n), Number(r), Number(p));
    return obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
  } catch {
    return false;
  }
}

/** Devolve a mensagem de erro ou null se a senha serve. */
export function validarSenha(senha: string, email: string): string | null {
  if (senha.length < 10) return "A senha precisa ter pelo menos 10 caracteres.";
  if (senha.length > 200) return "A senha pode ter no máximo 200 caracteres.";
  if (senha.trim().toLowerCase() === email.trim().toLowerCase()) return "A senha não pode ser igual ao e-mail.";
  return null;
}
