import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type Db } from "@/db/client";
import { applyMigrations } from "@/db/migrate";
import { ok } from "@/lib/testing/helpers";
import * as s from "./service";

const SECRET = "segredo-de-teste-com-mais-de-32-caracteres";
const PASSWORD = "senha-de-teste-123";
const t0 = new Date("2026-12-06T12:00:00Z");
const later = (ms: number) => new Date(t0.getTime() + ms);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
  applyMigrations(db);
});

async function owner() {
  const r = await s.createOwner(db, { name: "Ana", email: "ana@exemplo.com", password: PASSWORD }, t0);
  if (!r.ok) throw new Error("criarDono falhou");
  return r.user;
}

describe("primeiro acesso", () => {
  it("o primeiro cadastro vira Dono e o segundo é recusado", async () => {
    expect(s.userExists(db)).toBe(false);
    const u = await owner();
    expect(u.role).toBe("owner");
    expect(s.userExists(db)).toBe(true);
    const again = await s.createOwner(db, { name: "Outro", email: "o@exemplo.com", password: PASSWORD }, t0);
    expect(again).toEqual({ ok: false, reason: "already_configured" });
  });

  it("normaliza o e-mail e valida os campos", async () => {
    const u = await s.createOwner(db, { name: "Ana", email: "  ANA@Exemplo.com ", password: PASSWORD }, t0);
    expect(u.ok && u.user.email).toBe("ana@exemplo.com");
    const invalid = await s.createOwner(createMigratedDb(), { name: "", email: "x", password: "curta" }, t0);
    expect(invalid.ok).toBe(false);
  });

  it("não guarda a senha em claro", async () => {
    await owner();
    const rows = db.all<{ password_hash: string }>(sql`select password_hash from user`);
    expect(rows[0].password_hash.startsWith("scrypt$")).toBe(true);
    expect(rows[0].password_hash).not.toContain(PASSWORD);
  });
});

function createMigratedDb() {
  const d = createDb(":memory:");
  applyMigrations(d);
  return d;
}

describe("login e sessão", () => {
  it("entra com a senha certa e a sessão devolve o usuário", async () => {
    await owner();
    const r = await s.signIn(db, SECRET, { email: "ANA@exemplo.com", password: PASSWORD }, t0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(s.userByToken(db, SECRET, r.token, later(MIN))?.email).toBe("ana@exemplo.com");
    // o cookie guarda o token; o banco guarda só o hash
    const ids = db.all<{ id: string }>(sql`select id from session`).map((x) => x.id);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe(r.token);
  });

  it("senha errada e e-mail desconhecido dão a mesma resposta", async () => {
    await owner();
    const a = await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: "errada-errada" }, t0);
    const b = await s.signIn(db, SECRET, { email: "ninguem@exemplo.com", password: "errada-errada" }, t0);
    expect(a).toEqual({ ok: false, reason: "credentials" });
    expect(b).toEqual({ ok: false, reason: "credentials" });
  });

  it("bloqueia depois de 5 falhas, mesmo com a senha certa, e libera depois", async () => {
    await owner();
    for (let i = 0; i < 5; i++) await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: "errada-errada" }, later(i * MIN));
    const blocked = await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: PASSWORD }, later(6 * MIN));
    expect(blocked.ok).toBe(false);
    expect(!blocked.ok && blocked.reason).toBe("blocked");
    const granted = await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: PASSWORD }, later(30 * MIN));
    expect(granted.ok).toBe(true);
  });

  it("login certo zera as falhas", async () => {
    await owner();
    for (let i = 0; i < 4; i++) await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: "errada-errada" }, later(i * MIN));
    expect((await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: PASSWORD }, later(5 * MIN))).ok).toBe(true);
    for (let i = 0; i < 4; i++) await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: "errada-errada" }, later(6 * MIN + i));
    expect((await s.signIn(db, SECRET, { email: "ana@exemplo.com", password: PASSWORD }, later(7 * MIN))).ok).toBe(true);
  });

  it("a sessão expira em 30 dias, sai com encerrar e some com usuário inativo", async () => {
    const u = await owner();
    const r = await s.signIn(db, SECRET, { email: u.email, password: PASSWORD }, t0);
    if (!r.ok) throw new Error();
    expect(s.userByToken(db, SECRET, r.token, later(29 * DAY))).not.toBeNull();
    expect(s.userByToken(db, SECRET, r.token, later(31 * DAY))).toBeNull();
    expect(s.userByToken(db, SECRET, "token-que-nao-existe", t0)).toBeNull();
    s.endSession(db, SECRET, r.token);
    expect(s.userByToken(db, SECRET, r.token, later(MIN))).toBeNull();
  });

  it("usuário desativado não entra e perde a sessão aberta", async () => {
    const d = await owner();
    const c = await s.createInvitation(db, SECRET, { email: "gil@exemplo.com", role: "manager", byId: d.id }, t0);
    if (!c.ok) throw new Error();
    const g = await s.acceptInvitation(db, SECRET, c.token, { name: "Gil", password: PASSWORD }, t0);
    if (!g.ok) throw new Error();
    const gilSession = await s.signIn(db, SECRET, { email: "gil@exemplo.com", password: PASSWORD }, t0);
    if (!gilSession.ok) throw new Error();
    expect(s.setActive(db, g.user.id, false, d.id)).toEqual({ ok: true });
    expect(s.userByToken(db, SECRET, gilSession.token, later(MIN))).toBeNull();
    expect((await s.signIn(db, SECRET, { email: "gil@exemplo.com", password: PASSWORD }, later(MIN))).ok).toBe(false);
  });
});

describe("invitations", () => {
  it("o convite cria o usuário com o papel combinado e só funciona uma vez", async () => {
    const d = await owner();
    const c = await s.createInvitation(db, SECRET, { email: "Lia@Exemplo.com", role: "staff", byId: d.id }, t0);
    if (!c.ok) throw new Error();
    expect(s.readToken(db, SECRET, c.token, "invitation", later(MIN))).toMatchObject({ email: "lia@exemplo.com", role: "staff" });
    const r = await s.acceptInvitation(db, SECRET, c.token, { name: "Lia", password: PASSWORD }, later(MIN));
    expect(r.ok && r.user.role).toBe("staff");
    expect(await s.acceptInvitation(db, SECRET, c.token, { name: "Lia", password: PASSWORD }, later(2 * MIN))).toEqual({ ok: false, reason: "invalid" });
  });

  it("o convite expira em 7 dias", async () => {
    const d = await owner();
    const c = await s.createInvitation(db, SECRET, { email: "lia@exemplo.com", role: "staff", byId: d.id }, t0);
    if (!c.ok) throw new Error();
    expect(s.readToken(db, SECRET, c.token, "invitation", later(6 * DAY))).not.toBeNull();
    expect(s.readToken(db, SECRET, c.token, "invitation", later(8 * DAY))).toBeNull();
  });

  it("recusa convite para e-mail que já tem usuário e papel inválido", async () => {
    const d = await owner();
    expect(await s.createInvitation(db, SECRET, { email: "ana@exemplo.com", role: "manager", byId: d.id }, t0)).toEqual({ ok: false, reason: "email_in_use" });
    expect(await s.createInvitation(db, SECRET, { email: "x@exemplo.com", role: "visitante" as never, byId: d.id }, t0)).toEqual({ ok: false, reason: "invalid" });
  });

  it("um convite novo para o mesmo e-mail cancela o anterior", async () => {
    const d = await owner();
    const a = await s.createInvitation(db, SECRET, { email: "lia@exemplo.com", role: "staff", byId: d.id }, t0);
    const b = await s.createInvitation(db, SECRET, { email: "lia@exemplo.com", role: "manager", byId: d.id }, later(MIN));
    if (!a.ok || !b.ok) throw new Error();
    expect(s.readToken(db, SECRET, a.token, "invitation", later(2 * MIN))).toBeNull();
    expect(s.readToken(db, SECRET, b.token, "invitation", later(2 * MIN))).not.toBeNull();
  });

  it("não aceita convite com senha fraca e não consome o token", async () => {
    const d = await owner();
    const c = await s.createInvitation(db, SECRET, { email: "lia@exemplo.com", role: "staff", byId: d.id }, t0);
    if (!c.ok) throw new Error();
    const r = await s.acceptInvitation(db, SECRET, c.token, { name: "Lia", password: "curta" }, t0);
    expect(r.ok).toBe(false);
    expect((await s.acceptInvitation(db, SECRET, c.token, { name: "Lia", password: PASSWORD }, t0)).ok).toBe(true);
  });

  it("não deixa criar outro Dono por convite", async () => {
    const d = await owner();
    expect(await s.createInvitation(db, SECRET, { email: "x@exemplo.com", role: "owner", byId: d.id }, t0)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("recuperação de senha", () => {
  it("redefine a senha, derruba as sessões e o link só vale uma vez", async () => {
    const u = await owner();
    const session = await s.signIn(db, SECRET, { email: u.email, password: PASSWORD }, t0);
    if (!session.ok) throw new Error();
    const rec = await s.createRecovery(db, SECRET, "ana@exemplo.com", t0);
    if (!rec) throw new Error();
    expect(rec.token).toBeTruthy();
    const r = await s.resetPassword(db, SECRET, rec.token, "nova-senha-bem-forte", later(MIN));
    expect(r).toEqual({ ok: true });
    expect(s.userByToken(db, SECRET, session.token, later(2 * MIN))).toBeNull();
    expect((await s.signIn(db, SECRET, { email: u.email, password: PASSWORD }, later(3 * MIN))).ok).toBe(false);
    expect((await s.signIn(db, SECRET, { email: u.email, password: "nova-senha-bem-forte" }, later(4 * MIN))).ok).toBe(true);
    expect(await s.resetPassword(db, SECRET, rec.token, "outra-senha-bem-forte", later(5 * MIN))).toEqual({ ok: false, reason: "invalid" });
  });

  it("e-mail desconhecido não gera link (e quem chama não diferencia)", async () => {
    await owner();
    expect(await s.createRecovery(db, SECRET, "ninguem@exemplo.com", t0)).toBeNull();
  });

  it("o link de recuperação expira em 1 hora", async () => {
    await owner();
    const rec = await s.createRecovery(db, SECRET, "ana@exemplo.com", t0);
    if (!rec) throw new Error();
    expect(await s.resetPassword(db, SECRET, rec.token, "nova-senha-bem-forte", later(61 * MIN))).toEqual({ ok: false, reason: "invalid" });
  });

  it("token de convite não serve para recuperar senha e vice-versa", async () => {
    const d = await owner();
    const c = await s.createInvitation(db, SECRET, { email: "lia@exemplo.com", role: "staff", byId: d.id }, t0);
    if (!c.ok) throw new Error();
    expect(await s.resetPassword(db, SECRET, c.token, "nova-senha-bem-forte", t0)).toEqual({ ok: false, reason: "invalid" });
    const rec = await s.createRecovery(db, SECRET, "ana@exemplo.com", t0);
    if (!rec) throw new Error();
    expect((await s.acceptInvitation(db, SECRET, rec.token, { name: "Zé", password: PASSWORD }, t0)).ok).toBe(false);
  });
});

describe("gestão de usuários", () => {
  it("o último Dono ativo não pode ser desativado, nem o próprio usuário", async () => {
    const d = await owner();
    expect(s.setActive(db, d.id, false, d.id)).toEqual({ ok: false, reason: "own_user" });
    expect(s.setActive(db, 999, false, d.id)).toEqual({ ok: false, reason: "not_found" });
  });

  it("lista usuários e convites pendentes", async () => {
    const d = await owner();
    await s.createInvitation(db, SECRET, { email: "lia@exemplo.com", role: "staff", byId: d.id }, t0);
    expect(s.listUsers(db).map((u) => u.email)).toEqual(["ana@exemplo.com"]);
    expect(s.listPendingInvitations(db, later(MIN)).map((c) => c.email)).toEqual(["lia@exemplo.com"]);
    expect(s.listPendingInvitations(db, later(8 * DAY))).toEqual([]);
  });
});

describe("a própria conta", () => {
  const NEW = "outra-senha-456789";
  const login = async (email: string, password: string) => s.signIn(db, SECRET, { email, password }, t0);

  async function loggedIn() {
    const u = await owner();
    const here = await login(u.email, PASSWORD);
    const there = await login(u.email, PASSWORD);
    if (!here.ok || !there.ok) throw new Error("login falhou");
    return { u, here: here.token, there: there.token };
  }

  it("troca a senha, mantendo só a sessão atual", async () => {
    const { u, here, there } = await loggedIn();
    expect((await s.changePassword(db, SECRET, u.id, here, { current: "errada-errada", next: NEW }, t0)).ok).toBe(false);
    expect((await s.changePassword(db, SECRET, u.id, here, { current: PASSWORD, next: PASSWORD }, t0)).ok).toBe(false);
    expect(await s.changePassword(db, SECRET, u.id, here, { current: PASSWORD, next: NEW }, t0)).toEqual({ ok: true });
    expect(s.userByToken(db, SECRET, here, t0)?.id).toBe(u.id);
    expect(s.userByToken(db, SECRET, there, t0)).toBeNull();
    expect((await login(u.email, PASSWORD)).ok).toBe(false);
    expect((await login(u.email, NEW)).ok).toBe(true);
  });

  it("limita as tentativas de adivinhar a senha atual, sem bloquear o login", async () => {
    const { u } = await loggedIn();
    for (let i = 0; i < 5; i++) await s.confirmPassword(db, u.id, "errada-errada", t0);
    expect((await s.confirmPassword(db, u.id, PASSWORD, t0)).ok).toBe(false);
    expect((await login(u.email, PASSWORD)).ok).toBe(true);
  });

  it("troca o e-mail com a senha, recusando um já usado, e derruba os links pendentes", async () => {
    const { u } = await loggedIn();
    const invitation = await s.createInvitation(db, SECRET, { email: "bia@exemplo.com", role: "staff", byId: u.id }, t0);
    if (!invitation.ok) throw new Error("convite falhou");
    ok(await s.acceptInvitation(db, SECRET, invitation.token, { name: "Bia", password: PASSWORD }, t0));
    const recovery = await s.createRecovery(db, SECRET, u.email, t0);

    expect((await s.changeEmail(db, u.id, { email: "novo@exemplo.com", password: "errada-errada" }, t0)).ok).toBe(false);
    expect((await s.changeEmail(db, u.id, { email: "BIA@exemplo.com", password: PASSWORD }, t0)).ok).toBe(false);
    expect(await s.changeEmail(db, u.id, { email: " Novo@Exemplo.com ", password: PASSWORD }, t0)).toEqual({ ok: true });
    expect((await login("novo@exemplo.com", PASSWORD)).ok).toBe(true);
    expect(s.readToken(db, SECRET, recovery!.token, "recovery", t0)).toBeNull();
  });

  it("o pedido de troca vale para os outros e some quando a senha muda", async () => {
    const { u } = await loggedIn();
    const invitation = await s.createInvitation(db, SECRET, { email: "bia@exemplo.com", role: "staff", byId: u.id }, t0);
    if (!invitation.ok) throw new Error("convite falhou");
    const bia = ok(await s.acceptInvitation(db, SECRET, invitation.token, { name: "Bia", password: PASSWORD }, t0)).user;
    const session = await login(bia.email, PASSWORD);
    if (!session.ok) throw new Error("login falhou");
    const pending = () => s.userByToken(db, SECRET, session.token, t0)?.mustChangePassword;

    expect(s.requirePasswordChange(db, u.id, true, u.id)).toEqual({ ok: false, reason: "own_user" });
    expect(s.requirePasswordChange(db, bia.id, true, u.id)).toEqual({ ok: true });
    expect(pending()).toBe(true);
    ok(await s.changePassword(db, SECRET, bia.id, session.token, { current: PASSWORD, next: NEW }, t0));
    expect(pending()).toBe(false);

    s.requirePasswordChange(db, bia.id, true, u.id);
    const recovery = s.createRecoveryFor(db, SECRET, bia.id, u.id, t0)!;
    ok(await s.resetPassword(db, SECRET, recovery.token, "mais-uma-senha-000", t0));
    expect(s.listUsers(db).find((x) => x.id === bia.id)?.mustChangePassword).toBe(false);
  });
});
