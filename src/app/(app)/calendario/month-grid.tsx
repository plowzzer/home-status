import Link from "next/link";
import { weekday, type DateString } from "@/lib/domain/dates";
import { formatCurrencyShort } from "@/lib/domain/money";
import type { CalendarDay } from "@/lib/domain/calendar";
import type { MonthBlock, MonthReservation } from "@/lib/calendar/service";

const WEEK_DAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function MonthGrid({
  days,
  reservations,
  blocks,
  today,
  selected,
  dayHref,
}: {
  days: CalendarDay[];
  reservations: MonthReservation[];
  blocks: MonthBlock[];
  today: DateString;
  selected?: DateString;
  dayHref: (d: DateString) => string;
}) {
  const reservationById = new Map(reservations.map((r) => [r.id, r]));
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const empty = weekday(days[0].date);
  const alreadyShown = new Set<string>();

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="text-muted-foreground grid grid-cols-7 border-b text-center text-xs font-semibold">
        {WEEK_DAYS.map((s) => (
          <div key={s} className="py-2">
            {s}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: empty }, (_, i) => (
          <div key={`v${i}`} className="bg-muted/40 min-h-20 border-r border-b" />
        ))}
        {days.map((d) => {
          const day = Number(d.date.slice(8));
          const reservation = d.night?.type === "reservation" ? reservationById.get(d.night.id) : undefined;
          const block = d.night?.type === "block" ? blockById.get(d.night.id) : undefined;
          // O rótulo aparece uma vez por reserva/bloqueio no mês (no primeiro dia visível ou no começo da semana).
          const key = d.night ? `${d.night.type}${d.night.id}` : "";
          const showLabel = d.night && (!alreadyShown.has(key) || weekday(d.date) === 0);
          if (d.night) alreadyShown.add(key);
          return (
            <Link
              key={d.date}
              href={dayHref(d.date)}
              aria-label={`${day}${d.night ? (reservation ? ", reservado" : ", bloqueado") : ", livre"}`}
              className={[
                "relative flex min-h-20 flex-col gap-1 border-r border-b p-1.5 text-xs transition-colors hover:bg-secondary",
                reservation ? "bg-primary/10" : block ? "bg-muted" : "",
                d.date === selected ? "ring-primary ring-2 ring-inset" : "",
              ].join(" ")}
            >
              <span className="flex items-center justify-between">
                <span className={d.date === today ? "bg-primary text-primary-foreground grid size-5 place-items-center rounded-full font-bold" : "font-semibold"}>
                  {day}
                </span>
                {d.checkOuts.length > 0 ? <span className="text-muted-foreground text-[10px]">saída</span> : null}
              </span>
              {d.priceCents !== undefined ? (
                <span className={d.withAdjustment ? "text-primary font-semibold" : "text-muted-foreground"}>
                  {formatCurrencyShort(d.priceCents)}
                  {d.minimumStay ? <span className="font-normal"> · mín {d.minimumStay}</span> : null}
                </span>
              ) : null}
              {showLabel && reservation ? (
                <span className="bg-primary text-primary-foreground truncate rounded px-1.5 py-0.5 font-semibold">
                  {reservation.channel} · {reservation.guests}p
                </span>
              ) : null}
              {showLabel && block ? (
                <span className="bg-foreground/80 text-background truncate rounded px-1.5 py-0.5 font-semibold">{block.reason || "Bloqueio"}</span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
