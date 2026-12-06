import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import { enviarEmail } from "./email";

describe("enviarEmail", () => {
  it("monta e entrega a mensagem pelo transporte", async () => {
    const via = nodemailer.createTransport({ jsonTransport: true });
    expect(await enviarEmail({ para: "ana@exemplo.com", assunto: "Convite", texto: "Olá" }, via)).toBe(true);
  });

  it("sem SMTP devolve false em vez de lançar", async () => {
    expect(await enviarEmail({ para: "ana@exemplo.com", assunto: "x", texto: "y" }, null)).toBe(false);
  });

  it("falha do transporte devolve false", async () => {
    const via = nodemailer.createTransport({ jsonTransport: true });
    via.sendMail = async () => {
      throw new Error("recusado");
    };
    expect(await enviarEmail({ para: "a@b.co", assunto: "x", texto: "y" }, via)).toBe(false);
  });
});
