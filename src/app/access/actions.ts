"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { emailConfigured, sendEmail } from "@/lib/email";
import { ROLES, type Role } from "@/lib/access/policies";
import { sessionSecret } from "@/lib/access/secret";
import {
  acceptInvitation,
  changeEmail,
  changePassword,
  requirePasswordChange,
  createInvitation,
  createOwner,
  createRecovery,
  createRecoveryFor,
  setActive,
  signIn,
  resetPassword,
} from "@/lib/access/service";
import { requireAccess, requireUser, sessionToken, sessionUser, startSession, signOut, urlBase } from "@/lib/access/session";
import type { FormState } from "./state";

const text = (d: FormData, field: string) => String(d.get(field) ?? "");
const secret = () => sessionSecret(getDb());

function minutes(until: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
}

export async function signInAction(_: FormState, d: FormData): Promise<FormState> {
  const r = await signIn(getDb(), secret(), { email: text(d, "email"), password: text(d, "password") });
  if (!r.ok) {
    return r.reason === "blocked"
      ? { error: `Muitas tentativas. Tente de novo em ${minutes(r.until)} min.` }
      : { error: "E-mail ou senha incorretos." };
  }
  await startSession(r.token, r.expiresAt);
  const next = text(d, "next");
  redirect(next.startsWith("/autorizar?") ? next : "/");
}

export async function firstAccessAction(_: FormState, d: FormData): Promise<FormState> {
  if (text(d, "password") !== text(d, "confirmation")) return { error: "As senhas não são iguais." };
  const r = await createOwner(getDb(), { name: text(d, "name"), email: text(d, "email"), password: text(d, "password") });
  if (!r.ok) {
    if (r.reason === "already_configured") redirect("/entrar");
    return { error: r.message };
  }
  const login = await signIn(getDb(), secret(), { email: r.user.email, password: text(d, "password") });
  if (login.ok) {
    await startSession(login.token, login.expiresAt);
    redirect("/");
  }
  redirect("/entrar");
}

export async function acceptInvitationAction(token: string, _: FormState, d: FormData): Promise<FormState> {
  if (text(d, "password") !== text(d, "confirmation")) return { error: "As senhas não são iguais." };
  const r = await acceptInvitation(getDb(), secret(), token, { name: text(d, "name"), password: text(d, "password") });
  if (!r.ok) {
    if (r.reason === "dados") return { error: r.message };
    return { error: "Este convite não vale mais. Peça um novo ao Dono." };
  }
  const login = await signIn(getDb(), secret(), { email: r.user.email, password: text(d, "password") });
  if (login.ok) {
    await startSession(login.token, login.expiresAt);
    redirect("/");
  }
  redirect("/entrar");
}

export async function requestRecoveryAction(_: FormState, d: FormData): Promise<FormState> {
  const r = await createRecovery(getDb(), secret(), text(d, "email"));
  if (r && emailConfigured()) {
    const link = `${await urlBase()}/redefinir/${r.token}`;
    await sendEmail({
      for: r.user.email,
      subject: "Redefinir sua senha",
      text: `Olá, ${r.user.name}.\n\nPara escolher uma nova senha, abra o link (vale por 1 hora):\n${link}\n\nSe não foi você, ignore esta mensagem.`,
    });
  }
  // A resposta é a mesma exista a conta ou não, para não revelar quem tem acesso.
  return {
    warning: emailConfigured()
      ? "Se esse e-mail tiver conta, enviamos um link para redefinir a senha."
      : "O envio de e-mail não está configurado. Peça ao Dono para gerar um link na tela Usuários.",
  };
}

export async function resetPasswordAction(token: string, _: FormState, d: FormData): Promise<FormState> {
  if (text(d, "password") !== text(d, "confirmation")) return { error: "As senhas não são iguais." };
  const r = await resetPassword(getDb(), secret(), token, text(d, "password"));
  if (!r.ok) return { error: r.reason === "dados" ? r.message : "Este link não vale mais. Peça um novo." };
  redirect("/entrar?reset=1");
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/entrar");
}

// ---- A própria conta ----

async function newPassword(userId: number, d: FormData) {
  if (text(d, "password") !== text(d, "confirmation")) return { ok: false as const, message: "As senhas não são iguais." };
  return changePassword(getDb(), secret(), userId, await sessionToken(), { current: text(d, "current"), next: text(d, "password") });
}

export async function changePasswordAction(_: FormState, d: FormData): Promise<FormState> {
  const me = await requireUser();
  const r = await newPassword(me.id, d);
  return r.ok ? { warning: "Senha alterada. Nos outros aparelhos será preciso entrar de novo." } : { error: r.message };
}

/** A troca que o Dono pediu. Não usa requireUser, que mandaria de volta para esta mesma tela. */
export async function requiredPasswordChangeAction(_: FormState, d: FormData): Promise<FormState> {
  const me = await sessionUser();
  if (!me) redirect("/entrar");
  const r = await newPassword(me.id, d);
  if (!r.ok) return { error: r.message };
  redirect("/");
}

export async function changeEmailAction(_: FormState, d: FormData): Promise<FormState> {
  const me = await requireUser();
  const r = await changeEmail(getDb(), me.id, { email: text(d, "email"), password: text(d, "current") });
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return { warning: "E-mail alterado. Use o novo no próximo login." };
}

// ---- Gestão de usuários (só o Dono: exigirPode("usuarios", "escrever")) ----

export async function inviteAction(_: FormState, d: FormData): Promise<FormState> {
  const me = await requireAccess("users", "write");
  const role = text(d, "role") as Role;
  if (!ROLES.includes(role)) return { error: "Escolha um papel." };
  const r = await createInvitation(getDb(), secret(), { email: text(d, "email"), role, byId: me.id });
  if (!r.ok) {
    return { error: r.reason === "email_in_use" ? "Já existe um usuário com esse e-mail." : "Informe um e-mail válido e o papel Gestor ou Equipe." };
  }
  const link = `${await urlBase()}/convite/${r.token}`;
  const sent = emailConfigured()
    ? await sendEmail({
        for: r.email,
        subject: "Convite para a Gestão de Imóveis",
        text: `${me.name} convidou você para a Gestão de Imóveis.\n\nCrie sua senha pelo link (vale por 7 dias):\n${link}`,
      })
    : false;
  revalidatePath("/configuracoes/usuarios");
  return {
    warning: sent ? `Convite enviado para ${r.email}. O link também está abaixo.` : "Convite criado. Envie o link abaixo à pessoa (vale por 7 dias).",
    link,
  };
}

export async function generateRecoveryLinkAction(userId: number): Promise<FormState> {
  const me = await requireAccess("users", "write");
  const r = createRecoveryFor(getDb(), secret(), userId, me.id);
  if (!r) return { error: "Usuário não encontrado ou desativado." };
  return { warning: `Link para ${r.user.name} (vale por 1 hora):`, link: `${await urlBase()}/redefinir/${r.token}` };
}

export async function toggleActiveAction(userId: number, activate: boolean): Promise<void> {
  const me = await requireAccess("users", "write");
  setActive(getDb(), userId, activate, me.id);
  revalidatePath("/configuracoes/usuarios");
}

export async function requirePasswordChangeAction(userId: number, required: boolean): Promise<void> {
  const me = await requireAccess("users", "write");
  requirePasswordChange(getDb(), userId, required, me.id);
  revalidatePath("/configuracoes/usuarios");
}
