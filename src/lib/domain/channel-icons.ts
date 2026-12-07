// Ícones que um Canal pode usar. A tela desenha cada chave; aqui fica só a lista e os nomes.
export const CHANNEL_ICONS = [
  { key: "airbnb", label: "Airbnb" },
  { key: "booking", label: "Booking" },
  { key: "handshake", label: "Aperto de mão" },
  { key: "house", label: "Casa" },
  { key: "key", label: "Chave" },
  { key: "phone", label: "Telefone" },
  { key: "message", label: "Mensagem" },
  { key: "person", label: "Pessoa" },
  { key: "globe", label: "Site" },
] as const;

export type ChannelIconKey = (typeof CHANNEL_ICONS)[number]["key"];

export const DEFAULT_CHANNEL_ICON: ChannelIconKey = "handshake";

export function isChannelIcon(key: string): key is ChannelIconKey {
  return CHANNEL_ICONS.some((i) => i.key === key);
}
