import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, DoorClosed, DoorOpen, Moon, Repeat, TriangleAlert, Plus } from "lucide-react";
import { getDb } from "@/db/client";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { channelsUsedBy } from "@/lib/domain/channels";
import { channelIconsByName, listProperties, reservationChannels, todayOf } from "@/lib/calendar/service";
import { ChannelIcon } from "@/components/channel-icon";
import { buttonVariants } from "@/components/ui/button";
import { weekAgenda } from "@/lib/dashboard/service";
import { customerOptions } from "@/lib/customers/service";
import { formatPeriod, addDays, weekday, WEEKDAY_SHORT, type DateString } from "@/lib/domain/dates";
import { joinList } from "@/lib/domain/text";
import { dayLabel, weekdayName, type Week } from "@/lib/domain/week";
import { NewReservation } from "./reservas/new-reservation";
import { Agenda } from "./agenda";
import { BLOCK_STYLE, channelClass } from "@/components/channel-style";
import { PageHeader } from "@/components/page-header";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const card = "bg-card rounded-2xl border p-5 shadow-sm";

export default function Dashboard() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

function Counter({ icon, tone, label, value, note }: { icon: React.ReactNode; tone: string; label: string; value: string; note: string }) {
  return (
    <div className={`${card} flex flex-1 basis-48 flex-col gap-0.5`}>
      <span className="text-muted-foreground flex items-center gap-2.5 text-[13px] font-semibold">
        <span className={`inline-flex size-9 flex-none items-center justify-center rounded-xl ${tone}`}>{icon}</span>
        {label}
      </span>
      <span className="mt-2.5 text-3xl font-extrabold tracking-tight">{value}</span>
      <span className="text-muted-foreground text-[13px]">{note}</span>
    </div>
  );
}

async function Content() {
  const u = await requireAccess("dashboard");
  const role = u.role as Role;
  const db = getDb();
  const today = todayOf(new Date());
  const result = weekAgenda(db, u, today);
  if (!result.ok) return <p>{result.message}</p>;
  const { week } = result;

  const properties = listProperties(db, u);
  const canReserve = can(role, "reservation", "write");
  const channels = reservationChannels(db);
  const icons = channelIconsByName(db);
  // A legenda mostra os canais que algum destes imóveis usa, mais os que aparecem na semana.
  const inWeek = new Set(week.rows.flatMap((r) => r.cells.flatMap((c) => (c.cell.type === "reservation" ? [c.cell.channel] : []))));
  const usedByShown = channelsUsedBy(channels, properties.map((p) => p.id)).map((c) => c.name);
  const legend = [...new Set([...usedByShown, ...inWeek])];

  const { counters } = week;
  const percent = counters.availableNights === 0 ? 0 : Math.round((counters.occupiedNights / counters.availableNights) * 100);
  const incomplete = week.incompleteArrivals;
  const missingBoth = incomplete.some((r) => r.missing.customer) && incomplete.some((r) => r.missing.amount);
  const missingWhat = incomplete.some((r) => r.missing.customer) ? (missingBoth ? "cliente e valor bruto" : "cliente") : "valor bruto";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Esta semana"
        trail={[]}
        description={`${formatPeriod(week.start, addDays(week.end, -1))} · hoje é ${weekdayName(today)}, ${Number(today.slice(8))}`}
        actions={[
          {
            label: "Ver calendário",
            icon: <CalendarDays aria-hidden />,
            href: "/calendario",
            element: (
              <Link href="/calendario" className={buttonVariants({ variant: "outline", size: "pill" })}>
                <CalendarDays aria-hidden className="size-4" /> Ver calendário
              </Link>
            ),
          },
          canReserve && {
            label: "Nova reserva",
            icon: <Plus aria-hidden />,
            element: (
              <NewReservation
              properties={properties}
              channels={channels}
              customers={can(role, "customer", "read") ? customerOptions(db, u) : []}
              canSeeAmounts={can(role, "reservation_amounts", "read")}
              canPickCustomer={can(role, "customer", "read")}
              canCreateCustomer={can(role, "customer", "write")}
              canAddNote={can(role, "note", "write")}
            />
            ),
          },
        ]}
      />

      {properties.length === 0 ? (
        <p className="text-muted-foreground max-w-xl">
          {can(role, "property", "write") ? (
            <>
              Cadastre um imóvel em <Link className="text-primary font-semibold underline" href="/imoveis">Imóveis e preços</Link> para ver a semana.
            </>
          ) : (
            "Nenhum imóvel liberado para você ainda. Peça ao Dono."
          )}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <Counter
              icon={<DoorOpen aria-hidden className="size-[18px]" />}
              tone="bg-[#e6f0fc] text-[#0f4a96]"
              label="Chegadas"
              value={String(counters.arrivals)}
              note="no período"
            />
            <Counter
              icon={<DoorClosed aria-hidden className="size-[18px]" />}
              tone="bg-[#fff0e8] text-[#b4400a]"
              label="Saídas"
              value={String(counters.departures)}
              note={counters.departureDates.length === 0 ? "nenhuma no período" : joinList(counters.departureDates.map(weekdayName))}
            />
            <Counter
              icon={<Moon aria-hidden className="size-[18px]" />}
              tone="bg-[#e3f4ea] text-[#14573a]"
              label="Noites ocupadas"
              value={`${counters.occupiedNights} de ${counters.availableNights}`}
              note={`${percent}%; bloqueios não contam`}
            />
            <Counter
              icon={<Repeat aria-hidden className="size-[18px]" />}
              tone="bg-[#fff0e8] text-[#b4400a]"
              label="Viradas no mesmo dia"
              value={String(counters.turnovers.length)}
              note={counters.turnovers.length === 0 ? "nenhuma no período" : joinList(counters.turnovers.map((t) => `${dayLabel(t.date)}, ${t.propertyName}`))}
            />
          </div>

          <section className={card} aria-labelledby="imoveis">
            <h2 id="imoveis" className="text-[17px] font-bold">
              Imóveis na semana
            </h2>
            <p className="text-muted-foreground mt-1 mb-4 text-sm">Uma casa por noite, de {dayLabel(week.start)} a {dayLabel(addDays(week.end, -1))}.</p>
            <div className="overflow-x-auto">
              <div className="grid min-w-[24rem] grid-cols-[7rem_repeat(5,minmax(0,1fr))] gap-x-1">
                <span />
                {week.rows[0].cells.map(({ date }) => {
                  const isToday = date === today;
                  return (
                    <span
                      key={date}
                      aria-current={isToday ? "date" : undefined}
                      className={`flex flex-col items-center rounded-t-xl py-1.5 text-xs font-semibold ${isToday ? "bg-[#e6f0fc] text-[#0f4a96]" : "text-muted-foreground"}`}
                    >
                      <span className={isToday ? "font-bold uppercase" : "capitalize"}>{isToday ? "Hoje" : WEEKDAY_SHORT[weekday(date)]}</span>
                      <span className="text-base font-extrabold">{Number(date.slice(8))}</span>
                    </span>
                  );
                })}
                {week.rows.map((row) => (
                  <WeekRow key={row.property.id} row={row} today={today} icons={icons} />
                ))}
              </div>
            </div>
            <div className="text-muted-foreground mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5"><i className="bg-card inline-block size-3 rounded border" /> Livre</span>
              {legend.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5"><i className={`inline-grid size-5 place-items-center rounded border ${channelClass(icons[c])}`}><ChannelIcon icon={icons[c]} className="size-3" /></i> {c}</span>
              ))}
              <span className="inline-flex items-center gap-1.5"><i className={`inline-block size-3 rounded border ${BLOCK_STYLE}`} /> Bloqueio</span>
              <span className="inline-flex items-center gap-1.5"><i className="inline-block size-3 rounded border border-dashed border-[#b4400a]" /> Incompleta</span>
              <span className="flex-1" />
              <Link href="/calendario" className="text-primary inline-flex items-center gap-1 text-sm font-semibold">
                Abrir o calendário <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </section>

          <div className="flex flex-wrap items-start gap-6">
            <section className={`${card} min-w-0 flex-[3_1_28rem]`} aria-labelledby="agenda">
              <h2 id="agenda" className="flex items-center gap-2.5 text-[17px] font-bold">
                <span className="inline-flex size-8 flex-none items-center justify-center rounded-[10px] bg-[#e6f0fc] text-[#0f4a96]">
                  <CalendarDays aria-hidden className="size-4" />
                </span>
                Agenda da semana
              </h2>
              <p className="text-muted-foreground mt-1 mb-4 text-sm">Chegadas, saídas, bloqueios e quem está hospedado hoje, com o horário padrão de cada imóvel.</p>
              <Agenda days={week.days} today={today} icons={icons} />
            </section>

            {can(role, "customer", "read") ? (
              <section className={`${card} min-w-0 flex-[2_1_20rem]`} aria-labelledby="resolver">
                <h2 id="resolver" className="flex items-center gap-2.5 text-[17px] font-bold">
                  <span className="inline-flex size-8 flex-none items-center justify-center rounded-[10px] bg-[#fff0e8] text-[#b4400a]">
                    <TriangleAlert aria-hidden className="size-4" />
                  </span>
                  Para resolver
                </h2>
                {incomplete.length === 0 ? (
                  <p className="text-muted-foreground mt-3 text-sm">Nada pendente nas chegadas do período.</p>
                ) : (
                  <ul className="mt-3 flex flex-col gap-2">
                    <li>
                      <Link
                        href={`/reservas/${incomplete[0].reservationId}`}
                        className="hover:bg-secondary flex items-center gap-3 rounded-2xl border p-3 text-sm"
                      >
                        <span className="min-w-0 flex-1">
                          <b className="block">
                            {incomplete.length} {incomplete.length === 1 ? "reserva incompleta chega" : "reservas incompletas chegam"} {incomplete.length === 1 ? "" : "a partir de "}
                            {dayLabel(incomplete[0].date)}
                          </b>
                          <span className="text-muted-foreground">Faltam {missingWhat} antes da chegada</span>
                        </span>
                        <ArrowRight aria-hidden className="text-muted-foreground size-4 flex-none" />
                      </Link>
                    </li>
                  </ul>
                )}
              </section>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function WeekRow({ row, today, icons }: { row: Week["rows"][number]; today: DateString; icons: Record<string, string> }) {
  return (
    <>
      <span className="flex items-center truncate pr-2 text-sm font-semibold">{row.property.name}</span>
      {row.cells.map(({ date, cell }) => {
        const base = "block h-9 rounded-lg border";
        // O fundo do dia de hoje emenda com o do cabeçalho e forma uma coluna só.
        return (
          <span key={date} className={`p-0.5 ${date === today ? "bg-[#e6f0fc]" : ""}`}>
            {cell.type === "free" ? (
              <span className={`${base} bg-card`} />
            ) : cell.type === "block" ? (
              <span title="Bloqueio" className={`${base} ${BLOCK_STYLE}`} />
            ) : (
              <Link
                href={`/reservas/${cell.reservationId}`}
                title={`${cell.channel}${cell.incomplete ? " · incompleta" : ""}`}
                className={`${base} grid place-items-center ${channelClass(icons[cell.channel])} ${cell.incomplete ? "border-dashed border-[#b4400a]" : ""}`}
              >
                <ChannelIcon icon={icons[cell.channel]} className="size-4" />
                <span className="sr-only">{cell.channel}</span>
              </Link>
            )}
          </span>
        );
      })}
    </>
  );
}
