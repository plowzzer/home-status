import Link from "next/link";
import { ArrowUpRight, LogIn, LogOut } from "lucide-react";
import { ChannelIcon } from "@/components/channel-icon";
import { channelClass } from "@/components/channel-style";
import { CANCELLER_LABEL } from "@/lib/domain/cancellation";
import { formatDateBr, nightsBetween, type DateString } from "@/lib/domain/dates";
import { formatCurrency } from "@/lib/domain/money";
import { formatDayMonth } from "@/lib/domain/reservation-summary";
import type { ReservationListItem } from "@/lib/reservations/service";

function Stay({ kind, date }: { kind: "arrival" | "departure"; date: DateString }) {
  const arrival = kind === "arrival";
  const Icon = arrival ? LogIn : LogOut;
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-flex size-8 flex-none items-center justify-center rounded-xl ${arrival ? "bg-[#e6f0fc] text-[#0f4a96]" : "bg-[#fff0e8] text-[#b4400a]"}`}>
        <Icon aria-hidden className="size-4" />
      </span>
      <div>
        <dt className="text-muted-foreground text-xs">{arrival ? "Check-in" : "Check-out"}</dt>
        <dd className="font-semibold">{formatDayMonth(date)}</dd>
      </div>
    </div>
  );
}

/** O cartão inteiro abre a reserva: o link do título cobre toda a área. */
export function ReservationCard({ reservation: r, channelIcon, showCustomer }: { reservation: ReservationListItem; channelIcon: string; showCustomer: boolean }) {
  const nights = nightsBetween(r.checkIn, r.checkOut);
  return (
    <li className="bg-card hover:border-primary has-focus-visible:ring-ring/50 relative flex flex-col gap-3 rounded-2xl border p-4 text-sm has-focus-visible:ring-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className={`text-base leading-snug tracking-tight ${showCustomer && !r.customer ? "text-muted-foreground font-semibold" : "font-extrabold"}`}>
            <Link href={`/reservas/${r.id}`} className="outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']">
              {showCustomer ? (r.customer?.name ?? "Sem cliente") : r.property.name}
            </Link>
          </h3>
          {showCustomer ? <p className="text-muted-foreground text-sm">{r.property.name}</p> : null}
        </div>
        <ArrowUpRight aria-hidden className="text-muted-foreground size-5 flex-none" />
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        <Stay kind="arrival" date={r.checkIn} />
        <Stay kind="departure" date={r.checkOut} />
      </dl>

      {r.cancellation ? (
        <p className="text-muted-foreground">
          Desistência: {r.cancellation.cancelledBy ? CANCELLER_LABEL[r.cancellation.cancelledBy] : "—"}
          {r.cancellation.date ? ` em ${formatDateBr(r.cancellation.date)}` : ""}
          {r.cancellation.retainedAmountCents ? ` · retido ${formatCurrency(r.cancellation.retainedAmountCents)}` : ""}
        </p>
      ) : null}

      <div className="text-muted-foreground mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t pt-3">
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 text-xs leading-5 font-semibold ${channelClass(channelIcon)}`}>
          <ChannelIcon icon={channelIcon} className="size-3" />
          {r.channel}
        </span>
        <span>
          {nights} {nights === 1 ? "noite" : "noites"} · {r.guests} {r.guests === 1 ? "hóspede" : "hóspedes"}
        </span>
        {r.grossAmountCents !== undefined ? <span className="text-foreground ml-auto font-semibold">{formatCurrency(r.grossAmountCents)}</span> : null}
      </div>
    </li>
  );
}
