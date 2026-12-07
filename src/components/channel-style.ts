// Cores por canal e do bloqueio, as mesmas no calendário, na agenda e no formulário de reserva.

// A cor acompanha o ícone, não o nome: renomear o canal não a muda. Quem não usa o logo de uma
// plataforma fica com a cor da reserva direta.
const PLATFORM_STYLE: Record<string, string> = {
  airbnb: "bg-[#fde4dc] text-[#8a2d12] border-[#f0b9a8]",
  booking: "bg-[#dbe7fb] text-[#1d3f87] border-[#a9c0ec]",
};
const DIRECT_STYLE = "bg-[#d9efe3] text-[#14573a] border-[#a6d3bb]";
export const BLOCK_STYLE = "text-[#394152] border-[#b5bccb] bg-[repeating-linear-gradient(135deg,#e9edf3,#e9edf3_6px,#f1f3f7_6px,#f1f3f7_12px)]";

export function channelClass(icon: string): string {
  return PLATFORM_STYLE[icon] ?? DIRECT_STYLE;
}
