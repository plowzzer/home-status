import nodemailer, { type Transporter } from "nodemailer";

export type Message = { for: string; subject: string; text: string };

let transport: Transporter | null | undefined;

function environmentTransport(): Transporter | null {
  if (transport !== undefined) return transport;
  const url = process.env.SMTP_URL?.trim();
  transport = url ? nodemailer.createTransport(url) : null;
  return transport;
}

export function emailConfigured(): boolean {
  return environmentTransport() !== null;
}

/** Envia pelo SMTP configurado. Devolve false (sem lançar erro) quando não há SMTP ou o envio falha. */
export async function sendEmail(msg: Message, via: Transporter | null = environmentTransport()): Promise<boolean> {
  if (!via) return false;
  try {
    await via.sendMail({
      from: process.env.SMTP_FROM?.trim() || "Gestão de Imóveis <nao-responda@localhost>",
      to: msg.for,
      subject: msg.subject,
      text: msg.text,
    });
    return true;
  } catch (error) {
    console.error("Falha ao enviar e-mail:", error instanceof Error ? error.message : error);
    return false;
  }
}
