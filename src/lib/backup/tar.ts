import { createReadStream } from "node:fs";
import { open, stat, type FileHandle } from "node:fs/promises";

// O mínimo do formato tar (ustar) que o backup usa: arquivos comuns, com nomes curtos. Assim o backup também abre
// com `tar -xzf`, sem depender de uma biblioteca.

const BLOCK = 512;

export class TooBig extends Error {}

function header(name: string, size: number): Buffer {
  if (Buffer.byteLength(name) > 100) throw new Error(`Nome de arquivo longo demais para o backup: ${name}`);
  const h = Buffer.alloc(BLOCK);
  const octal = (value: number, offset: number, length: number) => h.write(value.toString(8).padStart(length - 1, "0"), offset);
  h.write(name, 0);
  octal(0o644, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(Math.floor(Date.now() / 1000), 136, 12);
  h.write("        ", 148); // o checksum é calculado com o próprio campo preenchido de espaços
  h.write("0", 156);
  h.write("ustar\x0000", 257);
  h.write(h.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0") + "\0 ", 148);
  return h;
}

const padding = (size: number) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/** Os bytes de um tar com os arquivos dados. Um arquivo que sumiu do disco fica de fora. */
export async function* packTar(files: { name: string; path: string }[]): AsyncGenerator<Buffer> {
  for (const file of files) {
    const info = await stat(file.path).catch(() => null);
    if (!info?.isFile()) continue;
    yield header(file.name, info.size);
    let sent = 0;
    for await (const chunk of createReadStream(file.path)) {
      sent += (chunk as Buffer).length;
      yield chunk as Buffer;
    }
    if (sent !== info.size) throw new Error(`O arquivo ${file.name} mudou durante o backup.`);
    yield padding(info.size);
  }
  yield Buffer.alloc(BLOCK * 2);
}

/**
 * Lê um tar e grava no disco os arquivos que `target` aceitar (devolve o caminho de destino, ou null para ignorar).
 * Quem decide o caminho é sempre `target`: o nome que vem no arquivo nunca é usado direto.
 */
export async function unpackTar(source: AsyncIterable<Buffer>, target: (name: string) => string | null, maxBytes: number): Promise<void> {
  let pending = Buffer.alloc(0);
  let total = 0;
  let left = 0; // bytes que faltam do arquivo atual
  let skip = 0; // enchimento até o próximo bloco
  let output: FileHandle | null = null;
  let finished = false;
  try {
    for await (const chunk of source) {
      total += chunk.length;
      if (total > maxBytes) throw new TooBig("O backup é grande demais.");
      if (finished) continue;
      pending = Buffer.concat([pending, chunk]);
      for (;;) {
        if (left > 0) {
          if (!pending.length) break;
          const part = pending.subarray(0, left);
          await output?.writeFile(part);
          left -= part.length;
          pending = pending.subarray(part.length);
          if (left === 0) {
            await output?.close();
            output = null;
          }
        } else if (skip > 0) {
          if (!pending.length) break;
          const used = Math.min(skip, pending.length);
          skip -= used;
          pending = pending.subarray(used);
        } else {
          if (pending.length < BLOCK) break;
          const h = pending.subarray(0, BLOCK);
          pending = pending.subarray(BLOCK);
          if (h.every((byte) => byte === 0)) {
            finished = true;
            break;
          }
          const field = (offset: number, length: number) => h.toString("utf8", offset, offset + length).replace(/\0[\s\S]*$/, "");
          const size = parseInt(field(124, 12).trim() || "0", 8);
          if (field(257, 5) !== "ustar" || !Number.isFinite(size) || size < 0) throw new Error("O arquivo não é um backup válido.");
          const type = field(156, 1);
          const path = type === "0" || type === "" ? target(field(0, 100).replace(/^\.\//, "")) : null;
          left = size;
          skip = padding(size).length;
          if (path) {
            output = await open(path, "w");
            if (size === 0) {
              await output.close();
              output = null;
            }
          }
        }
      }
    }
    if (!finished) throw new Error("O backup está incompleto.");
  } finally {
    await output?.close();
  }
}
