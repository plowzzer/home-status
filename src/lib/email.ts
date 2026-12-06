import nodemailer, { type Transporter } from "nodemailer";

export type Mensagem = { para: string; assunto: string; texto: string };

let transporte: Transporter | null | undefined;

function transporteDoAmbiente(): Transporter | null {
  if (transporte !== undefined) return transporte;
  const url = process.env.SMTP_URL?.trim();
  transporte = url ? nodemailer.createTransport(url) : null;
  return transporte;
}

export function emailConfigurado(): boolean {
  return transporteDoAmbiente() !== null;
}

/** Envia pelo SMTP configurado. Devolve false (sem lançar erro) quando não há SMTP ou o envio falha. */
export async function enviarEmail(msg: Mensagem, via: Transporter | null = transporteDoAmbiente()): Promise<boolean> {
  if (!via) return false;
  try {
    await via.sendMail({
      from: process.env.SMTP_FROM?.trim() || "Gestão de Imóveis <nao-responda@localhost>",
      to: msg.para,
      subject: msg.assunto,
      text: msg.texto,
    });
    return true;
  } catch (erro) {
    console.error("Falha ao enviar e-mail:", erro instanceof Error ? erro.message : erro);
    return false;
  }
}
