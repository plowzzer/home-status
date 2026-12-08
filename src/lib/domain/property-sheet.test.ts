import { describe, expect, it } from "vitest";
import { AMENITY_CATEGORIES, CATALOG_KEYS } from "./amenities";
import { EMPTY_SHEET, sheetText, validateSheet, type Amenity, type SheetContent } from "./property-sheet";

const amenity = (name: string, status: Amenity["status"], note = ""): Amenity => ({ key: null, id: 1, category: "bathroom", name, status, note });

const content = (extra: Partial<SheetContent> = {}): SheetContent => ({
  propertyName: "Casa da Praia",
  checkinTime: "15:00",
  checkoutTime: "11:00",
  info: EMPTY_SHEET,
  amenities: [],
  photoCaptions: [],
  ...extra,
});

describe("texto da ficha", () => {
  it("ficha vazia traz só nome, aviso e horários", () => {
    const text = sheetText(content());
    expect(text).toContain("Casa da Praia");
    expect(text).toContain("Check-in a partir de 15:00, check-out até 11:00");
    expect(text.match(/^## /gm)).toHaveLength(1);
  });

  it("separa o que tem, o que não tem e o que não foi confirmado", () => {
    const text = sheetText(
      content({ amenities: [amenity("Secador", "yes", "no armário"), amenity("Banheira", "no"), amenity("Xampu", "unknown", "ver com o caseiro"), amenity("Condicionador", "unknown")] }),
    );
    const [has, lacks, doubt] = [text.indexOf("tem\nBanheiro:\n- Secador: no armário"), text.indexOf("## O imóvel não tem\nBanheiro:\n- Banheira"), text.indexOf("## Não confirmado\nBanheiro:\n- Xampu: ver com o caseiro")];
    expect(has).toBeGreaterThan(0);
    expect(lacks).toBeGreaterThan(has);
    expect(doubt).toBeGreaterThan(lacks);
  });

  it("item da lista pronta sem marcação nem observação não entra", () => {
    const text = sheetText(content({ amenities: [{ ...amenity("Sauna", "unknown"), key: "sauna" }] }));
    expect(text).not.toContain("Sauna");
    expect(text).not.toContain("Não confirmado");
  });

  it("leva senhas, códigos, números e legendas", () => {
    const text = sheetText(content({ info: { ...EMPTY_SHEET, wifiPassword: "peixe123", lockCode: "4321", bathrooms: 1.5, beds: 0 }, photoCaptions: ["", "Suíte"] }));
    expect(text).toContain("Senha do Wi-Fi: peixe123");
    expect(text).toContain("Código da fechadura ou portão: 4321");
    expect(text).toContain("Banheiros: 1,5");
    expect(text).toContain("Camas: 0");
    expect(text).toContain("## Fotos (legendas)\n- Suíte");
  });
});

describe("validação da ficha", () => {
  it("aceita meio banheiro e recusa meio quarto", () => {
    expect(validateSheet({ bathrooms: 1.5 })).toBeNull();
    expect(validateSheet({ bedrooms: 1.5 })).toMatch("Quartos");
    expect(validateSheet({ beds: -1 })).toMatch("Camas");
    expect(validateSheet({ maxGuests: NaN })).toMatch("hóspedes");
  });

  it("limita o tamanho dos textos", () => {
    expect(validateSheet({ houseGuide: "a".repeat(4001) })).toMatch("Guia da casa");
    expect(validateSheet({ lockCode: "a".repeat(301) })).toMatch("Código");
  });
});

it("as chaves da lista de comodidades são únicas", () => {
  expect(CATALOG_KEYS.size).toBe(AMENITY_CATEGORIES.flatMap((c) => Object.keys(c.items)).length);
});
