// Cores por canal e do bloqueio, as mesmas no calendário, na agenda e no formulário de reserva.

export const CHANNEL_STYLE: Record<string, string> = {
  Airbnb: "bg-[#fde4dc] text-[#8a2d12] border-[#f0b9a8]",
  Booking: "bg-[#dbe7fb] text-[#1d3f87] border-[#a9c0ec]",
  Direto: "bg-[#d9efe3] text-[#14573a] border-[#a6d3bb]",
};
export const OTHER_CHANNEL = "bg-[#e6f0fc] text-[#0f4a96] border-[#a9c0ec]";
export const BLOCK_STYLE = "text-[#394152] border-[#b5bccb] bg-[repeating-linear-gradient(135deg,#e9edf3,#e9edf3_6px,#f1f3f7_6px,#f1f3f7_12px)]";

export function channelClass(channel: string): string {
  return CHANNEL_STYLE[channel] ?? OTHER_CHANNEL;
}
