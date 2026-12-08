// IDs que os Canais dão ao anúncio e à reserva. Chegam colados da plataforma, então aqui se limpa o que veio junto.

export const MAX_EXTERNAL_ID = 60;

/** Aceita o ID ou o endereço do anúncio (…/rooms/12345?…). null: é um endereço sem ID reconhecível. */
export function parseListingId(input: string): string | null {
  const text = input.trim();
  const room = text.match(/\/rooms\/(?:plus\/)?(\d+)/);
  if (room) return room[1];
  return text.includes("/") ? null : text;
}

export const normalizeReservationCode = (input: string): string => input.replace(/\s+/g, "").toUpperCase();

/** Link público do anúncio, para os canais em que se sabe montá-lo. */
export function listingUrl(channelIcon: string, listingId: string): string | null {
  return channelIcon === "airbnb" && /^\d+$/.test(listingId) ? `https://www.airbnb.com.br/rooms/${listingId}` : null;
}

/** Só plataformas têm anúncio: aluguel direto, telefone etc. ficam sem o campo. */
export const hasListings = (channelIcon: string): boolean => ["airbnb", "booking", "globe"].includes(channelIcon);
