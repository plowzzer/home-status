"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { emailConfigurado, enviarEmail } from "@/lib/email";
import { PAPEIS, type Papel } from "@/lib/acesso/politicas";
import { segredoDaSessao } from "@/lib/acesso/segredo";
import {
  aceitarConvite,
  criarConvite,
  criarDono,
  criarRecuperacao,
  criarRecuperacaoPara,
  definirAtivo,
  entrar,
  redefinirSenha,
} from "@/lib/acesso/servico";
import { exigirPode, iniciarSessao, sairDaSessao, urlBase } from "@/lib/acesso/sessao";
import type { EstadoForm } from "./estado";

const texto = (d: FormData, campo: string) => String(d.get(campo) ?? "");
const segredo = () => segredoDaSessao(getDb());

function minutos(ate: Date): number {
  return Math.max(1, Math.ceil((ate.getTime() - Date.now()) / 60_000));
}

export async function acaoEntrar(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const r = await entrar(getDb(), segredo(), { email: texto(d, "email"), senha: texto(d, "senha") });
  if (!r.ok) {
    return r.motivo === "bloqueado"
      ? { erro: `Muitas tentativas. Tente de novo em ${minutos(r.ate)} min.` }
      : { erro: "E-mail ou senha incorretos." };
  }
  await iniciarSessao(r.token, r.expiraEm);
  redirect("/");
}

export async function acaoPrimeiroAcesso(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  if (texto(d, "senha") !== texto(d, "confirmacao")) return { erro: "As senhas não são iguais." };
  const r = await criarDono(getDb(), { nome: texto(d, "nome"), email: texto(d, "email"), senha: texto(d, "senha") });
  if (!r.ok) {
    if (r.motivo === "ja_configurado") redirect("/entrar");
    return { erro: r.mensagem };
  }
  const login = await entrar(getDb(), segredo(), { email: r.usuario.email, senha: texto(d, "senha") });
  if (login.ok) {
    await iniciarSessao(login.token, login.expiraEm);
    redirect("/");
  }
  redirect("/entrar");
}

export async function acaoAceitarConvite(token: string, _: EstadoForm, d: FormData): Promise<EstadoForm> {
  if (texto(d, "senha") !== texto(d, "confirmacao")) return { erro: "As senhas não são iguais." };
  const r = await aceitarConvite(getDb(), segredo(), token, { nome: texto(d, "nome"), senha: texto(d, "senha") });
  if (!r.ok) {
    if (r.motivo === "dados") return { erro: r.mensagem };
    return { erro: "Este convite não vale mais. Peça um novo ao Dono." };
  }
  const login = await entrar(getDb(), segredo(), { email: r.usuario.email, senha: texto(d, "senha") });
  if (login.ok) {
    await iniciarSessao(login.token, login.expiraEm);
    redirect("/");
  }
  redirect("/entrar");
}

export async function acaoPedirRecuperacao(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const r = await criarRecuperacao(getDb(), segredo(), texto(d, "email"));
  if (r && emailConfigurado()) {
    const link = `${await urlBase()}/redefinir/${r.token}`;
    await enviarEmail({
      para: r.usuario.email,
      assunto: "Redefinir sua senha",
      texto: `Olá, ${r.usuario.nome}.\n\nPara escolher uma nova senha, abra o link (vale por 1 hora):\n${link}\n\nSe não foi você, ignore esta mensagem.`,
    });
  }
  // A resposta é a mesma exista a conta ou não, para não revelar quem tem acesso.
  return {
    aviso: emailConfigurado()
      ? "Se esse e-mail tiver conta, enviamos um link para redefinir a senha."
      : "O envio de e-mail não está configurado. Peça ao Dono para gerar um link na tela Usuários.",
  };
}

export async function acaoRedefinirSenha(token: string, _: EstadoForm, d: FormData): Promise<EstadoForm> {
  if (texto(d, "senha") !== texto(d, "confirmacao")) return { erro: "As senhas não são iguais." };
  const r = await redefinirSenha(getDb(), segredo(), token, texto(d, "senha"));
  if (!r.ok) return { erro: r.motivo === "dados" ? r.mensagem : "Este link não vale mais. Peça um novo." };
  redirect("/entrar?redefinida=1");
}

export async function acaoSair(): Promise<void> {
  await sairDaSessao();
  redirect("/entrar");
}

// ---- Gestão de usuários (só o Dono: exigirPode("usuarios", "escrever")) ----

export async function acaoConvidar(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const eu = await exigirPode("usuarios", "escrever");
  const papel = texto(d, "papel") as Papel;
  if (!PAPEIS.includes(papel)) return { erro: "Escolha um papel." };
  const r = await criarConvite(getDb(), segredo(), { email: texto(d, "email"), papel, porId: eu.id });
  if (!r.ok) {
    return { erro: r.motivo === "email_em_uso" ? "Já existe um usuário com esse e-mail." : "Informe um e-mail válido e o papel Gestor ou Equipe." };
  }
  const link = `${await urlBase()}/convite/${r.token}`;
  const enviado = emailConfigurado()
    ? await enviarEmail({
        para: r.email,
        assunto: "Convite para a Gestão de Imóveis",
        texto: `${eu.nome} convidou você para a Gestão de Imóveis.\n\nCrie sua senha pelo link (vale por 7 dias):\n${link}`,
      })
    : false;
  revalidatePath("/usuarios");
  return {
    aviso: enviado ? `Convite enviado para ${r.email}. O link também está abaixo.` : "Convite criado. Envie o link abaixo à pessoa (vale por 7 dias).",
    link,
  };
}

export async function acaoGerarLinkRecuperacao(usuarioId: number): Promise<EstadoForm> {
  const eu = await exigirPode("usuarios", "escrever");
  const r = criarRecuperacaoPara(getDb(), segredo(), usuarioId, eu.id);
  if (!r) return { erro: "Usuário não encontrado ou desativado." };
  return { aviso: `Link para ${r.usuario.nome} (vale por 1 hora):`, link: `${await urlBase()}/redefinir/${r.token}` };
}

export async function acaoAlternarAtivo(usuarioId: number, ativar: boolean): Promise<void> {
  const eu = await exigirPode("usuarios", "escrever");
  definirAtivo(getDb(), usuarioId, ativar, eu.id);
  revalidatePath("/usuarios");
}
