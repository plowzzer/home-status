import { describe, expect, it } from "vitest";
import { listingUrl, normalizeReservationCode, parseListingId } from "./external-ids";

describe("IDs dos canais", () => {
  it("tira o ID do endereço do anúncio", () => {
    expect(parseListingId(" 12345678 ")).toBe("12345678");
    expect(parseListingId("https://www.airbnb.com.br/rooms/12345678?source=x")).toBe("12345678");
    expect(parseListingId("airbnb.com/rooms/plus/99")).toBe("99");
    expect(parseListingId("https://www.airbnb.com.br/h/minha-casa")).toBeNull();
    expect(parseListingId("https://www.airbnb.com.br/hosting/listings/editor/12345678/details")).toBe("12345678");
    expect(parseListingId("airbnb.com.br")).toBeNull();
    expect(parseListingId("")).toBe("");
  });

  it("padroniza o código da reserva", () => {
    expect(normalizeReservationCode(" hm abc 123 ")).toBe("HMABC123");
  });

  it("só monta link para anúncio do Airbnb com ID numérico", () => {
    expect(listingUrl("airbnb", "12345")).toBe("https://www.airbnb.com.br/rooms/12345");
    expect(listingUrl("booking", "12345")).toBeNull();
    expect(listingUrl("airbnb", "abc")).toBeNull();
  });
});
