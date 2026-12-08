import Link from "next/link";
import { Ban, LogIn, LogOut, Repeat } from "lucide-react";
import { weekday, WEEKDAY_SHORT, type DateString } from "@/lib/domain/dates";
import { formatHour, weekdayName, type AgendaDay, type AgendaEvent } from "@/lib/domain/week";
import { ChannelIcon } from "@/components/channel-icon";
import { BLOCK_STYLE, channelClass } from "@/components/channel-style";

// Desenho da agenda da semana. O que entra em cada dia vem de domain/week.ts; aqui só se desenha.

function Pill({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 text-xs leading-5 font-semibold ${className}`}>{children}</span>;
}

function EventCard({ event, icons }: { event: AgendaEvent; icons: Record<string, string> }) {
  if (event.kind === "block") {
    return (
      <li className="flex items-start gap-3 rounded-2xl border p-3 text-sm">
        <span className={`mt-0.5 inline-flex size-8 flex-none items-center justify-center rounded-xl border ${BLOCK_STYLE}`}>
          <Ban aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Bloqueio</p>
          <p className="truncate">{event.propertyName}</p>
          <p className="text-muted-foreground">
            {event.reason || "Sem motivo"} · até {weekdayName(event.lastNight)} {Number(event.lastNight.slice(8))}
          </p>
        </div>
      </li>
    );
  }
  if (event.kind === "stay") {
    // Mais discreto que chegada e saída: não há nada a fazer, é só para saber que o imóvel está ocupado.
    return (
      <li className="bg-muted/60 relative flex items-center gap-3 rounded-2xl border border-dashed p-3 text-sm hover:bg-secondary">
        <span className={`inline-flex size-8 flex-none items-center justify-center rounded-xl border ${channelClass(icons[event.channel])}`}>
          <ChannelIcon icon={icons[event.channel]} className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate">
            <b>Hospedado</b> ·{" "}
            <Link href={`/reservas/${event.reservationId}`} className="font-semibold after:absolute after:inset-0 after:content-['']">
              {event.propertyName}
            </Link>
          </p>
          <p className="text-muted-foreground truncate">{event.customerName ?? `Reserva do ${event.channel}`}</p>
          <p className="text-muted-foreground">
            sai {weekdayName(event.checkOut)} {Number(event.checkOut.slice(8))}, até as {formatHour(event.time)}
          </p>
        </div>
      </li>
    );
  }
  const arrival = event.kind === "arrival";
  const who = event.customerName ?? `Reserva do ${event.channel}`;
  return (
    <li className="relative flex items-start gap-3 rounded-2xl border p-3 text-sm hover:bg-secondary">
      <span className={`mt-0.5 inline-flex size-8 flex-none items-center justify-center rounded-xl ${arrival ? "bg-[#e6f0fc] text-[#0f4a96]" : "bg-[#fff0e8] text-[#b4400a]"}`}>
        {arrival ? <LogIn aria-hidden className="size-4" /> : <LogOut aria-hidden className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-bold">{arrival ? "Chegada" : "Saída"}</p>
          {event.kind === "departure" && event.turnover ? (
            <Pill className="border-[#f0b9a8] bg-[#fff0e8] text-[#8a2d12]">
              <Repeat aria-hidden className="size-3" /> Virada
            </Pill>
          ) : null}
          {event.kind === "arrival" && event.incomplete ? <Pill className="border-[#f0b9a8] bg-[#fff0e8] text-[#8a2d12]">incompleta</Pill> : null}
        </div>
        <p className="truncate">
          <Link href={`/reservas/${event.reservationId}`} className="font-semibold after:absolute after:inset-0 after:content-['']">
            {event.propertyName}
          </Link>
        </p>
        <p className="text-muted-foreground truncate">{who}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <Pill className={channelClass(icons[event.channel])}>
            <ChannelIcon icon={icons[event.channel]} className="size-3" />
            {event.channel}
          </Pill>
          <span className="text-muted-foreground">
            {event.kind === "arrival" ? `${event.guests} ${event.guests === 1 ? "hóspede" : "hóspedes"} · a partir das ${formatHour(event.time)}` : `até as ${formatHour(event.time)}`}
          </span>
        </div>
      </div>
    </li>
  );
}

export function Agenda({ days, today, icons }: { days: AgendaDay[]; today: DateString; icons: Record<string, string> }) {
  return (
    <ol className="flex flex-col">
      {days.map((day) => {
        const isToday = day.date === today;
        return (
          <li key={day.date} className="grid grid-cols-[4.25rem_1fr] gap-3 border-t py-3 first:border-t-0 first:pt-0">
            <div className="flex flex-col items-start pt-1">
              {isToday ? <span className="text-primary text-xs font-bold uppercase">Hoje</span> : null}
              <span className={`text-sm capitalize ${isToday ? "text-primary font-bold" : "text-muted-foreground font-semibold"}`}>{WEEKDAY_SHORT[weekday(day.date)]}</span>
              <span className={`text-2xl leading-none font-extrabold ${isToday ? "text-primary" : ""}`}>{Number(day.date.slice(8))}</span>
            </div>
            {day.events.length === 0 ? (
              <p className="text-muted-foreground self-center text-sm">Sem movimento.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {day.events.map((e, i) => (
                  <EventCard key={`${e.kind}-${"reservationId" in e ? e.reservationId : e.blockId}-${i}`} event={e} icons={icons} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
