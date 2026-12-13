import { and, count, desc, eq, gt, inArray, isNull, lt, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { session, loginAttempt, accessToken, user, mcpCode, mcpConnection } from "@/db/schema";
import { WINDOW_MS, checkAttempts } from "./limit";
import { ROLES, type Role } from "./policies";
import { generateHash, validatePassword, verifyPassword } from "./password";
import { generateToken, tokenHash } from "./tokens";

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_DURATION_MS = 30 * DAY;
export const INVITATION_DURATION_MS = 7 * DAY;
export const RECOVERY_DURATION_MS = 60 * 60 * 1000;

export type User = typeof user.$inferSelect;
/** O que sai do serviço: nunca inclui o hash da senha. */
export type PublicUser = Omit<User, "passwordHash">;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function toPublicUser(u: User): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- o hash da senha nunca sai do serviço
  const { passwordHash, ...rest } = u;
  return rest;
}

function validateRegistration(name: string, email: string, password: string): string | null {
  if (!name.trim()) return "Informe o nome.";
  if (name.trim().length > 120) return "O nome pode ter no máximo 120 caracteres.";
  if (!isValidEmail(email)) return "Informe um e-mail válido.";
  return validatePassword(password, email);
}

// ---------- primeiro acesso ----------

export function userExists(db: Db): boolean {
  return (db.select({ n: count() }).from(user).get()?.n ?? 0) > 0;
}

export async function createOwner(
  db: Db,
  data: { name: string; email: string; password: string },
  now = new Date(),
): Promise<{ ok: true; user: PublicUser } | { ok: false; reason: "already_configured" } | { ok: false; reason: "invalid"; message: string }> {
  const email = normalizeEmail(data.email);
  const error = validateRegistration(data.name, email, data.password);
  if (error) return { ok: false, reason: "invalid", message: error };
  const passwordHash = await generateHash(data.password);
  // O SQLite só tem um escritor por vez: conferir e gravar na mesma transação impede dois "primeiros" donos.
  return db.transaction(
    (tx) => {
      if ((tx.select({ n: count() }).from(user).get()?.n ?? 0) > 0) return { ok: false as const, reason: "already_configured" as const };
      const u = tx.insert(user).values({ name: data.name.trim(), email, passwordHash, role: "owner", createdAt: now }).returning().get();
      return { ok: true as const, user: toPublicUser(u) };
    },
    { behavior: "immediate" },
  );
}

// ---------- login e sessão ----------

let fakeHash: Promise<string> | undefined;

export type LoginResult =
  | { ok: true; token: string; user: PublicUser; expiresAt: Date }
  | { ok: false; reason: "credentials" }
  | { ok: false; reason: "blocked"; until: Date };

export async function signIn(
  db: Db,
  secret: string,
  data: { email: string; password: string },
  now = new Date(),
): Promise<LoginResult> {
  const email = normalizeEmail(data.email);
  const failures = db
    .select({ attemptedAt: loginAttempt.attemptedAt })
    .from(loginAttempt)
    .where(and(eq(loginAttempt.key, email), gt(loginAttempt.attemptedAt, new Date(now.getTime() - WINDOW_MS))))
    .all()
    .map((f) => f.attemptedAt);
  const limit = checkAttempts(failures, now);
  if (limit.blocked && limit.until) return { ok: false, reason: "blocked", until: limit.until };

  const u = db.select().from(user).where(eq(user.email, email)).get();
  // Com e-mail desconhecido ainda gastamos o mesmo tempo de hash, para não revelar quem tem conta.
  fakeHash ??= generateHash("senha-falsa-para-igualar-o-tempo");
  const checks = await verifyPassword(data.password, u?.passwordHash ?? (await fakeHash));

  if (!u || !u.active || !checks) {
    db.delete(loginAttempt).where(lt(loginAttempt.attemptedAt, new Date(now.getTime() - WINDOW_MS))).run();
    db.insert(loginAttempt).values({ key: email, attemptedAt: now }).run();
    return { ok: false, reason: "credentials" };
  }

  db.delete(loginAttempt).where(eq(loginAttempt.key, email)).run();
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);
  db.insert(session).values({ id: tokenHash(token, secret), userId: u.id, createdAt: now, expiresAt }).run();
  return { ok: true, token, user: toPublicUser(u), expiresAt };
}

/** Devolve o usuário da sessão, ou null se ela não existe, expirou ou o usuário foi desativado. */
export function userByToken(db: Db, secret: string, token: string, now = new Date()): PublicUser | null {
  if (!token) return null;
  const id = tokenHash(token, secret);
  const row = db
    .select({ u: user })
    .from(session)
    .innerJoin(user, eq(user.id, session.userId))
    .where(and(eq(session.id, id), gt(session.expiresAt, now), eq(user.active, true)))
    .get();
  if (!row) return null;
  return toPublicUser(row.u);
}

export function endSession(db: Db, secret: string, token: string): void {
  db.delete(session).where(eq(session.id, tokenHash(token, secret))).run();
}

// ---------- convites e recuperação ----------

type TokenType = "invitation" | "recovery";

export type ValidToken = { id: number; email: string; role: Role | null; userId: number | null };

/** Confere um token de convite/recuperação sem consumi-lo. */
export function readToken(db: Db, secret: string, token: string, type: TokenType, now = new Date()): ValidToken | null {
  if (!token) return null;
  const row = db
    .select()
    .from(accessToken)
    .where(
      and(
        eq(accessToken.tokenHash, tokenHash(token, secret)),
        eq(accessToken.type, type),
        isNull(accessToken.usedAt),
        gt(accessToken.expiresAt, now),
      ),
    )
    .get();
  return row ? { id: row.id, email: row.email, role: row.role, userId: row.userId } : null;
}

export async function createInvitation(
  db: Db,
  secret: string,
  data: { email: string; role: Role; byId: number },
  now = new Date(),
): Promise<{ ok: true; token: string; expiresAt: Date; email: string } | { ok: false; reason: "email_in_use" | "invalid" }> {
  const email = normalizeEmail(data.email);
  // Só há um Dono (quem fez o primeiro acesso); os convites criam Gestor ou Equipe.
  if (!isValidEmail(email) || !ROLES.includes(data.role) || data.role === "owner") return { ok: false, reason: "invalid" };
  if (db.select({ id: user.id }).from(user).where(eq(user.email, email)).get()) return { ok: false, reason: "email_in_use" };
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + INVITATION_DURATION_MS);
  db.transaction((tx) => {
    // Um convite novo cancela o anterior para o mesmo e-mail.
    tx.update(accessToken)
      .set({ usedAt: now })
      .where(and(eq(accessToken.email, email), eq(accessToken.type, "invitation"), isNull(accessToken.usedAt)))
      .run();
    tx.insert(accessToken)
      .values({ type: "invitation", tokenHash: tokenHash(token, secret), email, role: data.role, createdById: data.byId, createdAt: now, expiresAt })
      .run();
  });
  return { ok: true, token, expiresAt, email };
}

export async function acceptInvitation(
  db: Db,
  secret: string,
  token: string,
  data: { name: string; password: string },
  now = new Date(),
): Promise<{ ok: true; user: PublicUser } | { ok: false; reason: "invalid" | "email_in_use" } | { ok: false; reason: "dados"; message: string }> {
  const invitation = readToken(db, secret, token, "invitation", now);
  if (!invitation || !invitation.role) return { ok: false, reason: "invalid" };
  const error = validateRegistration(data.name, invitation.email, data.password);
  if (error) return { ok: false, reason: "dados", message: error };
  const passwordHash = await generateHash(data.password);
  const role = invitation.role;
  return db.transaction(
    (tx) => {
      const consumed = tx
        .update(accessToken)
        .set({ usedAt: now })
        .where(and(eq(accessToken.id, invitation.id), isNull(accessToken.usedAt)))
        .run();
      if (consumed.changes === 0) return { ok: false as const, reason: "invalid" as const };
      if (tx.select({ id: user.id }).from(user).where(eq(user.email, invitation.email)).get())
        return { ok: false as const, reason: "email_in_use" as const };
      const u = tx.insert(user).values({ name: data.name.trim(), email: invitation.email, passwordHash, role, createdAt: now }).returning().get();
      return { ok: true as const, user: toPublicUser(u) };
    },
    { behavior: "immediate" },
  );
}

/** Para "esqueci a senha": devolve null quando o e-mail não tem conta (quem chama responde igual nos dois casos). */
export async function createRecovery(
  db: Db,
  secret: string,
  providedEmail: string,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date; user: PublicUser } | null> {
  const u = db.select().from(user).where(and(eq(user.email, normalizeEmail(providedEmail)), eq(user.active, true))).get();
  if (!u) return null;
  return generateRecovery(db, secret, u, null, now);
}

/** Para o Dono gerar o link de um usuário (quando não há e-mail configurado). */
export function createRecoveryFor(
  db: Db,
  secret: string,
  userId: number,
  byId: number,
  now = new Date(),
): { token: string; expiresAt: Date; user: PublicUser } | null {
  const u = db.select().from(user).where(and(eq(user.id, userId), eq(user.active, true))).get();
  return u ? generateRecovery(db, secret, u, byId, now) : null;
}

function generateRecovery(db: Db, secret: string, u: User, byId: number | null, now: Date) {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + RECOVERY_DURATION_MS);
  db.transaction((tx) => {
    tx.update(accessToken)
      .set({ usedAt: now })
      .where(and(eq(accessToken.userId, u.id), eq(accessToken.type, "recovery"), isNull(accessToken.usedAt)))
      .run();
    tx.insert(accessToken)
      .values({ type: "recovery", tokenHash: tokenHash(token, secret), email: u.email, userId: u.id, createdById: byId, createdAt: now, expiresAt })
      .run();
  });
  return { token, expiresAt, user: toPublicUser(u) };
}

export async function resetPassword(
  db: Db,
  secret: string,
  token: string,
  newPassword: string,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "invalid" } | { ok: false; reason: "dados"; message: string }> {
  const r = readToken(db, secret, token, "recovery", now);
  if (!r || r.userId === null) return { ok: false, reason: "invalid" };
  const error = validatePassword(newPassword, r.email);
  if (error) return { ok: false, reason: "dados", message: error };
  const passwordHash = await generateHash(newPassword);
  const userId = r.userId;
  return db.transaction(
    (tx) => {
      const consumed = tx
        .update(accessToken)
        .set({ usedAt: now })
        .where(and(eq(accessToken.id, r.id), isNull(accessToken.usedAt)))
        .run();
      if (consumed.changes === 0) return { ok: false as const, reason: "invalid" as const };
      tx.update(user).set({ passwordHash, mustChangePassword: false }).where(eq(user.id, userId)).run();
      tx.delete(session).where(eq(session.userId, userId)).run(); // quem estava logado precisa entrar de novo
      tx.delete(mcpConnection).where(eq(mcpConnection.userId, userId)).run();
      tx.delete(mcpCode).where(eq(mcpCode.userId, userId)).run();
      tx.delete(loginAttempt).where(eq(loginAttempt.key, r.email)).run();
      return { ok: true as const };
    },
    { behavior: "immediate" },
  );
}

// ---------- a própria conta ----------

type AccountResult = { ok: true } | { ok: false; message: string };

/**
 * Confirma a senha de quem já está logado, antes de algo sensível. Tem o mesmo limite de tentativas do login, em
 * contagem separada: quem se apossar de uma sessão não consegue adivinhar a senha, nem bloquear o login do dono dela.
 */
export async function confirmPassword(db: Db, userId: number, password: string, now = new Date()): Promise<AccountResult> {
  const key = `confirm:${userId}`;
  const failures = db
    .select({ attemptedAt: loginAttempt.attemptedAt })
    .from(loginAttempt)
    .where(and(eq(loginAttempt.key, key), gt(loginAttempt.attemptedAt, new Date(now.getTime() - WINDOW_MS))))
    .all()
    .map((f) => f.attemptedAt);
  if (checkAttempts(failures, now).blocked) return { ok: false, message: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
  const u = db.select().from(user).where(eq(user.id, userId)).get();
  if (!u || !(await verifyPassword(password, u.passwordHash))) {
    db.insert(loginAttempt).values({ key, attemptedAt: now }).run();
    return { ok: false, message: "Senha atual incorreta." };
  }
  db.delete(loginAttempt).where(eq(loginAttempt.key, key)).run();
  return { ok: true };
}

/** Troca a própria senha. As outras sessões do usuário caem; a atual (`token`) continua. */
export async function changePassword(
  db: Db,
  secret: string,
  userId: number,
  token: string,
  data: { current: string; next: string },
  now = new Date(),
): Promise<AccountResult> {
  const confirmed = await confirmPassword(db, userId, data.current, now);
  if (!confirmed.ok) return confirmed;
  const u = db.select().from(user).where(eq(user.id, userId)).get()!;
  const error = validatePassword(data.next, u.email);
  if (error) return { ok: false, message: error };
  if (data.next === data.current) return { ok: false, message: "A nova senha precisa ser diferente da atual." };
  const passwordHash = await generateHash(data.next);
  db.transaction((tx) => {
    tx.update(user).set({ passwordHash, mustChangePassword: false }).where(eq(user.id, userId)).run();
    tx.delete(session).where(and(eq(session.userId, userId), ne(session.id, tokenHash(token, secret)))).run();
    tx.delete(mcpConnection).where(eq(mcpConnection.userId, userId)).run();
    tx.delete(mcpCode).where(eq(mcpCode.userId, userId)).run();
    tx.update(accessToken).set({ usedAt: now }).where(and(eq(accessToken.userId, userId), isNull(accessToken.usedAt))).run();
  });
  return { ok: true };
}

export async function changeEmail(db: Db, userId: number, data: { email: string; password: string }, now = new Date()): Promise<AccountResult> {
  const confirmed = await confirmPassword(db, userId, data.password, now);
  if (!confirmed.ok) return confirmed;
  const email = normalizeEmail(data.email);
  if (!isValidEmail(email)) return { ok: false, message: "Informe um e-mail válido." };
  return db.transaction(
    (tx) => {
      const holder = tx.select({ id: user.id }).from(user).where(eq(user.email, email)).get();
      if (holder) return { ok: false as const, message: holder.id === userId ? "Esse já é o seu e-mail." : "Já existe um usuário com esse e-mail." };
      tx.update(user).set({ email }).where(eq(user.id, userId)).run();
      // Links pendentes ficam presos ao endereço antigo (e um convite para o novo já não serve): todos caem.
      tx.update(accessToken).set({ usedAt: now }).where(and(eq(accessToken.userId, userId), isNull(accessToken.usedAt))).run();
      tx.update(accessToken).set({ usedAt: now }).where(and(eq(accessToken.email, email), isNull(accessToken.usedAt))).run();
      return { ok: true as const };
    },
    { behavior: "immediate" },
  );
}

// ---------- gestão de usuários (só o Dono) ----------

/** Pede (ou cancela o pedido) que outro usuário troque a senha no próximo acesso. */
export function requirePasswordChange(
  db: Db,
  targetId: number,
  required: boolean,
  byId: number,
): { ok: true } | { ok: false; reason: "own_user" | "not_found" } {
  if (targetId === byId) return { ok: false, reason: "own_user" };
  const changed = db.update(user).set({ mustChangePassword: required }).where(eq(user.id, targetId)).run().changes;
  return changed ? { ok: true } : { ok: false, reason: "not_found" };
}

export function listUsers(db: Db): PublicUser[] {
  return db.select().from(user).orderBy(user.name).all().map(toPublicUser);
}

export function listPendingInvitations(db: Db, now = new Date()) {
  return db
    .select({ id: accessToken.id, email: accessToken.email, role: accessToken.role, expiresAt: accessToken.expiresAt })
    .from(accessToken)
    .where(and(eq(accessToken.type, "invitation"), isNull(accessToken.usedAt), gt(accessToken.expiresAt, now)))
    .orderBy(desc(accessToken.createdAt))
    .all();
}

export function setActive(
  db: Db,
  targetId: number,
  active: boolean,
  byId: number,
): { ok: true } | { ok: false; reason: "own_user" | "not_found" } {
  if (targetId === byId) return { ok: false, reason: "own_user" };
  const target = db.select({ id: user.id }).from(user).where(eq(user.id, targetId)).get();
  if (!target) return { ok: false, reason: "not_found" };
  db.transaction((tx) => {
    tx.update(user).set({ active }).where(eq(user.id, targetId)).run();
    if (!active) tx.delete(session).where(eq(session.userId, targetId)).run();
  });
  return { ok: true };
}

/** Limpeza de rotina: sessões e tokens vencidos. */
export function cleanExpired(db: Db, now = new Date()): void {
  db.delete(session).where(lt(session.expiresAt, now)).run();
  db.delete(accessToken).where(and(lt(accessToken.expiresAt, new Date(now.getTime() - 30 * DAY)), inArray(accessToken.type, ["invitation", "recovery"]))).run();
}
