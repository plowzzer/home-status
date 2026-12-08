// IDs que os Canais dão ao anúncio e à reserva. Chegam colados da plataforma, então aqui se limpa o que veio junto.

export const MAX_EXTERNAL_ID = 60;

/** Aceita o ID, o endereço do anúncio (…/rooms/12345) ou o do painel do anfitrião (…/listings/editor/12345). null: é um endereço sem ID reconhecível. */
export function parseListingId(input: string): string | null {
  const text = input.trim();
  const found = text.match(/\/(?:rooms(?:\/plus)?|listings(?:\/editor)?)\/(\d+)/);
  if (found) return found[1];
  return /[/.]/.test(text) ? null : text;
}

export const normalizeReservationCode = (input: string): string => input.replace(/\s+/g, "").toUpperCase();

/** Link público do anúncio, para os canais em que se sabe montá-lo. */
export function listingUrl(channelIcon: string, listingId: string): string | null {
  return channelIcon === "airbnb" && /^\d+$/.test(listingId) ? `https://www.airbnb.com.br/rooms/${listingId}` : null;
}

/** Pelo ícone, quais canais parecem plataforma com anúncio (inclusive "Site"): só eles pedem o ID. */
export const hasListings = (channelIcon: string): boolean => ["airbnb", "booking", "globe"].includes(channelIcon);
