import { describe, expect, it } from "vitest";
import { maskDocument, maskPhone } from "./masks";

describe("maskDocument", () => {
  it("formata 11 dígitos como CPF", () => {
    expect(maskDocument("12345678909")).toBe("123.456.789-09");
    expect(maskDocument("123 456 789 09")).toBe("123.456.789-09");
    expect(maskDocument("123.456.789-09")).toBe("123.456.789-09");
  });

  it("deixa passaporte e outros documentos como estão", () => {
    expect(maskDocument("FZ123456")).toBe("FZ123456");
    expect(maskDocument("12.345.678")).toBe("12.345.678");
    expect(maskDocument("123456789012")).toBe("123456789012");
    expect(maskDocument("")).toBe("");
  });

  it("tira a máscara quando se apaga um dígito do CPF", () => {
    expect(maskDocument("123.456.789-0")).toBe("1234567890");
  });
});

describe("maskPhone", () => {
  it("vai formatando enquanto se digita", () => {
    expect(maskPhone("16")).toBe("16");
    expect(maskPhone("169")).toBe("(16) 9");
    expect(maskPhone("1633330000")).toBe("(16) 3333-0000");
    expect(maskPhone("16999990000")).toBe("(16) 99999-0000");
    expect(maskPhone("(16) ")).toBe("16");
  });

  it("descarta o zero antes do DDD", () => {
    expect(maskPhone("016999990000")).toBe("(16) 99999-0000");
  });

  it("não mexe em número de fora nem em texto misturado", () => {
    expect(maskPhone("+1 415 555 0000")).toBe("+1 415 555 0000");
    expect(maskPhone("11 99999-0000 / ana@x.com")).toBe("11 99999-0000 / ana@x.com");
    expect(maskPhone("5511999990000")).toBe("5511999990000");
  });
});
