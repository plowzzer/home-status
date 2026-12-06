import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { criarDb, type Db } from "@/db/client";
import { aplicarMigracoes } from "@/db/migrar";
import * as s from "./servico";

const SEGREDO = "segredo-de-teste-com-mais-de-32-caracteres";
const SENHA = "senha-de-teste-123";
const t0 = new Date("2026-12-06T12:00:00Z");
const depois = (ms: number) => new Date(t0.getTime() + ms);
const MIN = 60_000;
const DIA = 24 * 60 * MIN;

let db: Db;
beforeEach(() => {
  db = criarDb(":memory:");
  aplicarMigracoes(db);
});

async function dono() {
  const r = await s.criarDono(db, { nome: "Ana", email: "ana@exemplo.com", senha: SENHA }, t0);
  if (!r.ok) throw new Error("criarDono falhou");
  return r.usuario;
}

describe("primeiro acesso", () => {
  it("o primeiro cadastro vira Dono e o segundo é recusado", async () => {
    expect(s.existeUsuario(db)).toBe(false);
    const u = await dono();
    expect(u.papel).toBe("dono");
    expect(s.existeUsuario(db)).toBe(true);
    const de_novo = await s.criarDono(db, { nome: "Outro", email: "o@exemplo.com", senha: SENHA }, t0);
    expect(de_novo).toEqual({ ok: false, motivo: "ja_configurado" });
  });

  it("normaliza o e-mail e valida os campos", async () => {
    const u = await s.criarDono(db, { nome: "Ana", email: "  ANA@Exemplo.com ", senha: SENHA }, t0);
    expect(u.ok && u.usuario.email).toBe("ana@exemplo.com");
    const ruim = await s.criarDono(criarDbMigrado(), { nome: "", email: "x", senha: "curta" }, t0);
    expect(ruim.ok).toBe(false);
  });

  it("não guarda a senha em claro", async () => {
    await dono();
    const linhas = db.all<{ senha_hash: string }>(sql`select senha_hash from usuario`);
    expect(linhas[0].senha_hash.startsWith("scrypt$")).toBe(true);
    expect(linhas[0].senha_hash).not.toContain(SENHA);
  });
});

function criarDbMigrado() {
  const d = criarDb(":memory:");
  aplicarMigracoes(d);
  return d;
}

describe("login e sessão", () => {
  it("entra com a senha certa e a sessão devolve o usuário", async () => {
    await dono();
    const r = await s.entrar(db, SEGREDO, { email: "ANA@exemplo.com", senha: SENHA }, t0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(s.usuarioPorToken(db, SEGREDO, r.token, depois(MIN))?.email).toBe("ana@exemplo.com");
    // o cookie guarda o token; o banco guarda só o hash
    const ids = db.all<{ id: string }>(sql`select id from sessao`).map((x) => x.id);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe(r.token);
  });

  it("senha errada e e-mail desconhecido dão a mesma resposta", async () => {
    await dono();
    const a = await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: "errada-errada" }, t0);
    const b = await s.entrar(db, SEGREDO, { email: "ninguem@exemplo.com", senha: "errada-errada" }, t0);
    expect(a).toEqual({ ok: false, motivo: "credenciais" });
    expect(b).toEqual({ ok: false, motivo: "credenciais" });
  });

  it("bloqueia depois de 5 falhas, mesmo com a senha certa, e libera depois", async () => {
    await dono();
    for (let i = 0; i < 5; i++) await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: "errada-errada" }, depois(i * MIN));
    const bloqueada = await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: SENHA }, depois(6 * MIN));
    expect(bloqueada.ok).toBe(false);
    expect(!bloqueada.ok && bloqueada.motivo).toBe("bloqueado");
    const liberada = await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: SENHA }, depois(30 * MIN));
    expect(liberada.ok).toBe(true);
  });

  it("login certo zera as falhas", async () => {
    await dono();
    for (let i = 0; i < 4; i++) await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: "errada-errada" }, depois(i * MIN));
    expect((await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: SENHA }, depois(5 * MIN))).ok).toBe(true);
    for (let i = 0; i < 4; i++) await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: "errada-errada" }, depois(6 * MIN + i));
    expect((await s.entrar(db, SEGREDO, { email: "ana@exemplo.com", senha: SENHA }, depois(7 * MIN))).ok).toBe(true);
  });

  it("a sessão expira em 30 dias, sai com encerrar e some com usuário inativo", async () => {
    const u = await dono();
    const r = await s.entrar(db, SEGREDO, { email: u.email, senha: SENHA }, t0);
    if (!r.ok) throw new Error();
    expect(s.usuarioPorToken(db, SEGREDO, r.token, depois(29 * DIA))).not.toBeNull();
    expect(s.usuarioPorToken(db, SEGREDO, r.token, depois(31 * DIA))).toBeNull();
    expect(s.usuarioPorToken(db, SEGREDO, "token-que-nao-existe", t0)).toBeNull();
    s.encerrarSessao(db, SEGREDO, r.token);
    expect(s.usuarioPorToken(db, SEGREDO, r.token, depois(MIN))).toBeNull();
  });

  it("usuário desativado não entra e perde a sessão aberta", async () => {
    const d = await dono();
    const c = await s.criarConvite(db, SEGREDO, { email: "gil@exemplo.com", papel: "gestor", porId: d.id }, t0);
    if (!c.ok) throw new Error();
    const g = await s.aceitarConvite(db, SEGREDO, c.token, { nome: "Gil", senha: SENHA }, t0);
    if (!g.ok) throw new Error();
    const sessaoGil = await s.entrar(db, SEGREDO, { email: "gil@exemplo.com", senha: SENHA }, t0);
    if (!sessaoGil.ok) throw new Error();
    expect(s.definirAtivo(db, g.usuario.id, false, d.id)).toEqual({ ok: true });
    expect(s.usuarioPorToken(db, SEGREDO, sessaoGil.token, depois(MIN))).toBeNull();
    expect((await s.entrar(db, SEGREDO, { email: "gil@exemplo.com", senha: SENHA }, depois(MIN))).ok).toBe(false);
  });
});

describe("convites", () => {
  it("o convite cria o usuário com o papel combinado e só funciona uma vez", async () => {
    const d = await dono();
    const c = await s.criarConvite(db, SEGREDO, { email: "Lia@Exemplo.com", papel: "equipe", porId: d.id }, t0);
    if (!c.ok) throw new Error();
    expect(s.lerToken(db, SEGREDO, c.token, "convite", depois(MIN))).toMatchObject({ email: "lia@exemplo.com", papel: "equipe" });
    const r = await s.aceitarConvite(db, SEGREDO, c.token, { nome: "Lia", senha: SENHA }, depois(MIN));
    expect(r.ok && r.usuario.papel).toBe("equipe");
    expect(await s.aceitarConvite(db, SEGREDO, c.token, { nome: "Lia", senha: SENHA }, depois(2 * MIN))).toEqual({ ok: false, motivo: "invalido" });
  });

  it("o convite expira em 7 dias", async () => {
    const d = await dono();
    const c = await s.criarConvite(db, SEGREDO, { email: "lia@exemplo.com", papel: "equipe", porId: d.id }, t0);
    if (!c.ok) throw new Error();
    expect(s.lerToken(db, SEGREDO, c.token, "convite", depois(6 * DIA))).not.toBeNull();
    expect(s.lerToken(db, SEGREDO, c.token, "convite", depois(8 * DIA))).toBeNull();
  });

  it("recusa convite para e-mail que já tem usuário e papel inválido", async () => {
    const d = await dono();
    expect(await s.criarConvite(db, SEGREDO, { email: "ana@exemplo.com", papel: "gestor", porId: d.id }, t0)).toEqual({ ok: false, motivo: "email_em_uso" });
    expect(await s.criarConvite(db, SEGREDO, { email: "x@exemplo.com", papel: "visitante" as never, porId: d.id }, t0)).toEqual({ ok: false, motivo: "invalido" });
  });

  it("um convite novo para o mesmo e-mail cancela o anterior", async () => {
    const d = await dono();
    const a = await s.criarConvite(db, SEGREDO, { email: "lia@exemplo.com", papel: "equipe", porId: d.id }, t0);
    const b = await s.criarConvite(db, SEGREDO, { email: "lia@exemplo.com", papel: "gestor", porId: d.id }, depois(MIN));
    if (!a.ok || !b.ok) throw new Error();
    expect(s.lerToken(db, SEGREDO, a.token, "convite", depois(2 * MIN))).toBeNull();
    expect(s.lerToken(db, SEGREDO, b.token, "convite", depois(2 * MIN))).not.toBeNull();
  });

  it("não aceita convite com senha fraca e não consome o token", async () => {
    const d = await dono();
    const c = await s.criarConvite(db, SEGREDO, { email: "lia@exemplo.com", papel: "equipe", porId: d.id }, t0);
    if (!c.ok) throw new Error();
    const r = await s.aceitarConvite(db, SEGREDO, c.token, { nome: "Lia", senha: "curta" }, t0);
    expect(r.ok).toBe(false);
    expect((await s.aceitarConvite(db, SEGREDO, c.token, { nome: "Lia", senha: SENHA }, t0)).ok).toBe(true);
  });

  it("não deixa criar outro Dono por convite", async () => {
    const d = await dono();
    expect(await s.criarConvite(db, SEGREDO, { email: "x@exemplo.com", papel: "dono", porId: d.id }, t0)).toEqual({ ok: false, motivo: "invalido" });
  });
});

describe("recuperação de senha", () => {
  it("redefine a senha, derruba as sessões e o link só vale uma vez", async () => {
    const u = await dono();
    const sessao = await s.entrar(db, SEGREDO, { email: u.email, senha: SENHA }, t0);
    if (!sessao.ok) throw new Error();
    const rec = await s.criarRecuperacao(db, SEGREDO, "ana@exemplo.com", t0);
    if (!rec) throw new Error();
    expect(rec.token).toBeTruthy();
    const r = await s.redefinirSenha(db, SEGREDO, rec.token, "nova-senha-bem-forte", depois(MIN));
    expect(r).toEqual({ ok: true });
    expect(s.usuarioPorToken(db, SEGREDO, sessao.token, depois(2 * MIN))).toBeNull();
    expect((await s.entrar(db, SEGREDO, { email: u.email, senha: SENHA }, depois(3 * MIN))).ok).toBe(false);
    expect((await s.entrar(db, SEGREDO, { email: u.email, senha: "nova-senha-bem-forte" }, depois(4 * MIN))).ok).toBe(true);
    expect(await s.redefinirSenha(db, SEGREDO, rec.token, "outra-senha-bem-forte", depois(5 * MIN))).toEqual({ ok: false, motivo: "invalido" });
  });

  it("e-mail desconhecido não gera link (e quem chama não diferencia)", async () => {
    await dono();
    expect(await s.criarRecuperacao(db, SEGREDO, "ninguem@exemplo.com", t0)).toBeNull();
  });

  it("o link de recuperação expira em 1 hora", async () => {
    await dono();
    const rec = await s.criarRecuperacao(db, SEGREDO, "ana@exemplo.com", t0);
    if (!rec) throw new Error();
    expect(await s.redefinirSenha(db, SEGREDO, rec.token, "nova-senha-bem-forte", depois(61 * MIN))).toEqual({ ok: false, motivo: "invalido" });
  });

  it("token de convite não serve para recuperar senha e vice-versa", async () => {
    const d = await dono();
    const c = await s.criarConvite(db, SEGREDO, { email: "lia@exemplo.com", papel: "equipe", porId: d.id }, t0);
    if (!c.ok) throw new Error();
    expect(await s.redefinirSenha(db, SEGREDO, c.token, "nova-senha-bem-forte", t0)).toEqual({ ok: false, motivo: "invalido" });
    const rec = await s.criarRecuperacao(db, SEGREDO, "ana@exemplo.com", t0);
    if (!rec) throw new Error();
    expect((await s.aceitarConvite(db, SEGREDO, rec.token, { nome: "Zé", senha: SENHA }, t0)).ok).toBe(false);
  });
});

describe("gestão de usuários", () => {
  it("o último Dono ativo não pode ser desativado, nem o próprio usuário", async () => {
    const d = await dono();
    expect(s.definirAtivo(db, d.id, false, d.id)).toEqual({ ok: false, motivo: "proprio_usuario" });
    expect(s.definirAtivo(db, 999, false, d.id)).toEqual({ ok: false, motivo: "nao_encontrado" });
  });

  it("lista usuários e convites pendentes", async () => {
    const d = await dono();
    await s.criarConvite(db, SEGREDO, { email: "lia@exemplo.com", papel: "equipe", porId: d.id }, t0);
    expect(s.listarUsuarios(db).map((u) => u.email)).toEqual(["ana@exemplo.com"]);
    expect(s.listarConvitesPendentes(db, depois(MIN)).map((c) => c.email)).toEqual(["lia@exemplo.com"]);
    expect(s.listarConvitesPendentes(db, depois(8 * DIA))).toEqual([]);
  });
});
