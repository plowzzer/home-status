import { Globe, Handshake, House, KeyRound, MessageCircle, Phone, UserRound, type LucideIcon } from "lucide-react";
import { siAirbnb, siBookingdotcom } from "simple-icons";
import { DEFAULT_CHANNEL_ICON, isChannelIcon, type ChannelIconKey } from "@/lib/domain/channel-icons";

const BRANDS = { airbnb: siAirbnb, booking: siBookingdotcom };
const GENERIC: Record<Exclude<ChannelIconKey, keyof typeof BRANDS>, LucideIcon> = {
  handshake: Handshake,
  house: House,
  key: KeyRound,
  phone: Phone,
  message: MessageCircle,
  person: UserRound,
  globe: Globe,
};

/** O ícone de um Canal: o logo do Airbnb ou do Booking, ou um ícone genérico. Sempre decorativo: o nome acompanha. */
export function ChannelIcon({ icon, className = "size-3.5" }: { icon: string | undefined; className?: string }) {
  const key: ChannelIconKey = icon && isChannelIcon(icon) ? icon : DEFAULT_CHANNEL_ICON;
  const classes = `inline-block shrink-0 ${className}`;
  if (key === "airbnb" || key === "booking") {
    return (
      <svg viewBox="0 0 24 24" fill={`#${BRANDS[key].hex}`} className={classes} aria-hidden>
        <path d={BRANDS[key].path} />
      </svg>
    );
  }
  const Icon = GENERIC[key];
  return <Icon className={classes} aria-hidden />;
}
