import { and, count, desc, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { sessao, tentativaLogin, tokenAcesso, usuario } from "@/db/schema";
import { JANELA_MS, avaliarTentativas } from "./limite";
import { PAPEIS, type Papel } from "./politicas";
import { gerarHash, validarSenha, verificarSenha } from "./senha";
import { gerarToken, hashDoToken } from "./tokens";

const DIA = 24 * 60 * 60 * 1000;
export const DURACAO_SESSAO_MS = 30 * DIA;
export const DURACAO_CONVITE_MS = 7 * DIA;
export const DURACAO_RECUPERACAO_MS = 60 * 60 * 1000;

export type Usuario = typeof usuario.$inferSelect;
/** O que sai do serviço: nunca inclui o hash da senha. */
export type UsuarioPublico = Omit<Usuario, "senhaHash">;

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

function emailValido(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function publico(u: Usuario): UsuarioPublico {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- o hash da senha nunca sai do serviço
  const { senhaHash, ...resto } = u;
  return resto;
}

function validarCadastro(nome: string, email: string, senha: string): string | null {
  if (!nome.trim()) return "Informe o nome.";
  if (nome.trim().length > 120) return "O nome pode ter no máximo 120 caracteres.";
  if (!emailValido(email)) return "Informe um e-mail válido.";
  return validarSenha(senha, email);
}

// ---------- primeiro acesso ----------

export function existeUsuario(db: Db): boolean {
  return (db.select({ n: count() }).from(usuario).get()?.n ?? 0) > 0;
}

export async function criarDono(
  db: Db,
  dados: { nome: string; email: string; senha: string },
  agora = new Date(),
): Promise<{ ok: true; usuario: UsuarioPublico } | { ok: false; motivo: "ja_configurado" } | { ok: false; motivo: "invalido"; mensagem: string }> {
  const email = normalizarEmail(dados.email);
  const erro = validarCadastro(dados.nome, email, dados.senha);
  if (erro) return { ok: false, motivo: "invalido", mensagem: erro };
  const senhaHash = await gerarHash(dados.senha);
  // O SQLite só tem um escritor por vez: conferir e gravar na mesma transação impede dois "primeiros" donos.
  return db.transaction(
    (tx) => {
      if ((tx.select({ n: count() }).from(usuario).get()?.n ?? 0) > 0) return { ok: false as const, motivo: "ja_configurado" as const };
      const u = tx.insert(usuario).values({ nome: dados.nome.trim(), email, senhaHash, papel: "dono", criadoEm: agora }).returning().get();
      return { ok: true as const, usuario: publico(u) };
    },
    { behavior: "immediate" },
  );
}

// ---------- login e sessão ----------

let hashFalso: Promise<string> | undefined;

export type ResultadoLogin =
  | { ok: true; token: string; usuario: UsuarioPublico; expiraEm: Date }
  | { ok: false; motivo: "credenciais" }
  | { ok: false; motivo: "bloqueado"; ate: Date };

export async function entrar(
  db: Db,
  segredo: string,
  dados: { email: string; senha: string },
  agora = new Date(),
): Promise<ResultadoLogin> {
  const email = normalizarEmail(dados.email);
  const falhas = db
    .select({ em: tentativaLogin.em })
    .from(tentativaLogin)
    .where(and(eq(tentativaLogin.chave, email), gt(tentativaLogin.em, new Date(agora.getTime() - JANELA_MS))))
    .all()
    .map((f) => f.em);
  const limite = avaliarTentativas(falhas, agora);
  if (limite.bloqueado && limite.ate) return { ok: false, motivo: "bloqueado", ate: limite.ate };

  const u = db.select().from(usuario).where(eq(usuario.email, email)).get();
  // Com e-mail desconhecido ainda gastamos o mesmo tempo de hash, para não revelar quem tem conta.
  hashFalso ??= gerarHash("senha-falsa-para-igualar-o-tempo");
  const confere = await verificarSenha(dados.senha, u?.senhaHash ?? (await hashFalso));

  if (!u || !u.ativo || !confere) {
    db.delete(tentativaLogin).where(lt(tentativaLogin.em, new Date(agora.getTime() - JANELA_MS))).run();
    db.insert(tentativaLogin).values({ chave: email, em: agora }).run();
    return { ok: false, motivo: "credenciais" };
  }

  db.delete(tentativaLogin).where(eq(tentativaLogin.chave, email)).run();
  const token = gerarToken();
  const expiraEm = new Date(agora.getTime() + DURACAO_SESSAO_MS);
  db.insert(sessao).values({ id: hashDoToken(token, segredo), usuarioId: u.id, criadaEm: agora, expiraEm }).run();
  return { ok: true, token, usuario: publico(u), expiraEm };
}

/** Devolve o usuário da sessão, ou null se ela não existe, expirou ou o usuário foi desativado. */
export function usuarioPorToken(db: Db, segredo: string, token: string, agora = new Date()): UsuarioPublico | null {
  if (!token) return null;
  const id = hashDoToken(token, segredo);
  const linha = db
    .select({ u: usuario })
    .from(sessao)
    .innerJoin(usuario, eq(usuario.id, sessao.usuarioId))
    .where(and(eq(sessao.id, id), gt(sessao.expiraEm, agora), eq(usuario.ativo, true)))
    .get();
  if (!linha) return null;
  return publico(linha.u);
}

export function encerrarSessao(db: Db, segredo: string, token: string): void {
  db.delete(sessao).where(eq(sessao.id, hashDoToken(token, segredo))).run();
}

// ---------- convites e recuperação ----------

type TipoToken = "convite" | "recuperacao";

export type TokenValido = { id: number; email: string; papel: Papel | null; usuarioId: number | null };

/** Confere um token de convite/recuperação sem consumi-lo. */
export function lerToken(db: Db, segredo: string, token: string, tipo: TipoToken, agora = new Date()): TokenValido | null {
  if (!token) return null;
  const linha = db
    .select()
    .from(tokenAcesso)
    .where(
      and(
        eq(tokenAcesso.tokenHash, hashDoToken(token, segredo)),
        eq(tokenAcesso.tipo, tipo),
        isNull(tokenAcesso.usadoEm),
        gt(tokenAcesso.expiraEm, agora),
      ),
    )
    .get();
  return linha ? { id: linha.id, email: linha.email, papel: linha.papel, usuarioId: linha.usuarioId } : null;
}

export async function criarConvite(
  db: Db,
  segredo: string,
  dados: { email: string; papel: Papel; porId: number },
  agora = new Date(),
): Promise<{ ok: true; token: string; expiraEm: Date; email: string } | { ok: false; motivo: "email_em_uso" | "invalido" }> {
  const email = normalizarEmail(dados.email);
  // Só há um Dono (quem fez o primeiro acesso); os convites criam Gestor ou Equipe.
  if (!emailValido(email) || !PAPEIS.includes(dados.papel) || dados.papel === "dono") return { ok: false, motivo: "invalido" };
  if (db.select({ id: usuario.id }).from(usuario).where(eq(usuario.email, email)).get()) return { ok: false, motivo: "email_em_uso" };
  const token = gerarToken();
  const expiraEm = new Date(agora.getTime() + DURACAO_CONVITE_MS);
  db.transaction((tx) => {
    // Um convite novo cancela o anterior para o mesmo e-mail.
    tx.update(tokenAcesso)
      .set({ usadoEm: agora })
      .where(and(eq(tokenAcesso.email, email), eq(tokenAcesso.tipo, "convite"), isNull(tokenAcesso.usadoEm)))
      .run();
    tx.insert(tokenAcesso)
      .values({ tipo: "convite", tokenHash: hashDoToken(token, segredo), email, papel: dados.papel, criadoPorId: dados.porId, criadoEm: agora, expiraEm })
      .run();
  });
  return { ok: true, token, expiraEm, email };
}

export async function aceitarConvite(
  db: Db,
  segredo: string,
  token: string,
  dados: { nome: string; senha: string },
  agora = new Date(),
): Promise<{ ok: true; usuario: UsuarioPublico } | { ok: false; motivo: "invalido" | "email_em_uso" } | { ok: false; motivo: "dados"; mensagem: string }> {
  const convite = lerToken(db, segredo, token, "convite", agora);
  if (!convite || !convite.papel) return { ok: false, motivo: "invalido" };
  const erro = validarCadastro(dados.nome, convite.email, dados.senha);
  if (erro) return { ok: false, motivo: "dados", mensagem: erro };
  const senhaHash = await gerarHash(dados.senha);
  const papel = convite.papel;
  return db.transaction(
    (tx) => {
      const consumido = tx
        .update(tokenAcesso)
        .set({ usadoEm: agora })
        .where(and(eq(tokenAcesso.id, convite.id), isNull(tokenAcesso.usadoEm)))
        .run();
      if (consumido.changes === 0) return { ok: false as const, motivo: "invalido" as const };
      if (tx.select({ id: usuario.id }).from(usuario).where(eq(usuario.email, convite.email)).get())
        return { ok: false as const, motivo: "email_em_uso" as const };
      const u = tx.insert(usuario).values({ nome: dados.nome.trim(), email: convite.email, senhaHash, papel, criadoEm: agora }).returning().get();
      return { ok: true as const, usuario: publico(u) };
    },
    { behavior: "immediate" },
  );
}

/** Para "esqueci a senha": devolve null quando o e-mail não tem conta (quem chama responde igual nos dois casos). */
export async function criarRecuperacao(
  db: Db,
  segredo: string,
  emailInformado: string,
  agora = new Date(),
): Promise<{ token: string; expiraEm: Date; usuario: UsuarioPublico } | null> {
  const u = db.select().from(usuario).where(and(eq(usuario.email, normalizarEmail(emailInformado)), eq(usuario.ativo, true))).get();
  if (!u) return null;
  return gerarRecuperacao(db, segredo, u, null, agora);
}

/** Para o Dono gerar o link de um usuário (quando não há e-mail configurado). */
export function criarRecuperacaoPara(
  db: Db,
  segredo: string,
  usuarioId: number,
  porId: number,
  agora = new Date(),
): { token: string; expiraEm: Date; usuario: UsuarioPublico } | null {
  const u = db.select().from(usuario).where(and(eq(usuario.id, usuarioId), eq(usuario.ativo, true))).get();
  return u ? gerarRecuperacao(db, segredo, u, porId, agora) : null;
}

function gerarRecuperacao(db: Db, segredo: string, u: Usuario, porId: number | null, agora: Date) {
  const token = gerarToken();
  const expiraEm = new Date(agora.getTime() + DURACAO_RECUPERACAO_MS);
  db.transaction((tx) => {
    tx.update(tokenAcesso)
      .set({ usadoEm: agora })
      .where(and(eq(tokenAcesso.usuarioId, u.id), eq(tokenAcesso.tipo, "recuperacao"), isNull(tokenAcesso.usadoEm)))
      .run();
    tx.insert(tokenAcesso)
      .values({ tipo: "recuperacao", tokenHash: hashDoToken(token, segredo), email: u.email, usuarioId: u.id, criadoPorId: porId, criadoEm: agora, expiraEm })
      .run();
  });
  return { token, expiraEm, usuario: publico(u) };
}

export async function redefinirSenha(
  db: Db,
  segredo: string,
  token: string,
  novaSenha: string,
  agora = new Date(),
): Promise<{ ok: true } | { ok: false; motivo: "invalido" } | { ok: false; motivo: "dados"; mensagem: string }> {
  const r = lerToken(db, segredo, token, "recuperacao", agora);
  if (!r || r.usuarioId === null) return { ok: false, motivo: "invalido" };
  const erro = validarSenha(novaSenha, r.email);
  if (erro) return { ok: false, motivo: "dados", mensagem: erro };
  const senhaHash = await gerarHash(novaSenha);
  const usuarioId = r.usuarioId;
  return db.transaction(
    (tx) => {
      const consumido = tx
        .update(tokenAcesso)
        .set({ usadoEm: agora })
        .where(and(eq(tokenAcesso.id, r.id), isNull(tokenAcesso.usadoEm)))
        .run();
      if (consumido.changes === 0) return { ok: false as const, motivo: "invalido" as const };
      tx.update(usuario).set({ senhaHash }).where(eq(usuario.id, usuarioId)).run();
      tx.delete(sessao).where(eq(sessao.usuarioId, usuarioId)).run(); // quem estava logado precisa entrar de novo
      tx.delete(tentativaLogin).where(eq(tentativaLogin.chave, r.email)).run();
      return { ok: true as const };
    },
    { behavior: "immediate" },
  );
}

// ---------- gestão de usuários (só o Dono) ----------

export function listarUsuarios(db: Db): UsuarioPublico[] {
  return db.select().from(usuario).orderBy(usuario.nome).all().map(publico);
}

export function listarConvitesPendentes(db: Db, agora = new Date()) {
  return db
    .select({ id: tokenAcesso.id, email: tokenAcesso.email, papel: tokenAcesso.papel, expiraEm: tokenAcesso.expiraEm })
    .from(tokenAcesso)
    .where(and(eq(tokenAcesso.tipo, "convite"), isNull(tokenAcesso.usadoEm), gt(tokenAcesso.expiraEm, agora)))
    .orderBy(desc(tokenAcesso.criadoEm))
    .all();
}

export function definirAtivo(
  db: Db,
  alvoId: number,
  ativo: boolean,
  porId: number,
): { ok: true } | { ok: false; motivo: "proprio_usuario" | "nao_encontrado" } {
  if (alvoId === porId) return { ok: false, motivo: "proprio_usuario" };
  const alvo = db.select({ id: usuario.id }).from(usuario).where(eq(usuario.id, alvoId)).get();
  if (!alvo) return { ok: false, motivo: "nao_encontrado" };
  db.transaction((tx) => {
    tx.update(usuario).set({ ativo }).where(eq(usuario.id, alvoId)).run();
    if (!ativo) tx.delete(sessao).where(eq(sessao.usuarioId, alvoId)).run();
  });
  return { ok: true };
}

/** Limpeza de rotina: sessões e tokens vencidos. */
export function limparVencidos(db: Db, agora = new Date()): void {
  db.delete(sessao).where(lt(sessao.expiraEm, agora)).run();
  db.delete(tokenAcesso).where(and(lt(tokenAcesso.expiraEm, new Date(agora.getTime() - 30 * DIA)), inArray(tokenAcesso.tipo, ["convite", "recuperacao"]))).run();
}
