import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import { sendEmail } from "./email";

describe("enviarEmail", () => {
  it("monta e entrega a mensagem pelo transporte", async () => {
    const via = nodemailer.createTransport({ jsonTransport: true });
    expect(await sendEmail({ for: "ana@exemplo.com", subject: "Convite", text: "Olá" }, via)).toBe(true);
  });

  it("sem SMTP devolve false em vez de lançar", async () => {
    expect(await sendEmail({ for: "ana@exemplo.com", subject: "x", text: "y" }, null)).toBe(false);
  });

  it("falha do transporte devolve false", async () => {
    const via = nodemailer.createTransport({ jsonTransport: true });
    via.sendMail = async () => {
      throw new Error("recusado");
    };
    expect(await sendEmail({ for: "a@b.co", subject: "x", text: "y" }, via)).toBe(false);
  });
});
