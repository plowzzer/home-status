import Link from "next/link";
import { addDays, MONDAY_FIRST, weekday, WEEKDAY_LABELS, type DateString } from "@/lib/domain/dates";
import { dayFraction, placeSegments, type Placed, type Segment } from "@/lib/domain/lanes";
import { ChannelIcon } from "@/components/channel-icon";
import { BLOCK_STYLE, CHANNEL_STYLE, OTHER_CHANNEL } from "@/components/channel-style";
import { formatCurrency, formatCurrencyShort } from "@/lib/domain/money";
import type { CalendarDay } from "@/lib/domain/calendar";
import type { MonthBlock, MonthReservation, VisibleProperty } from "@/lib/calendar/service";

// Desenho do calendário: faixas coloridas por canal, uma por reserva ou bloqueio, sobre uma grade de dias.
// A posição das faixas vem de lanes.ts (puro); aqui só se desenha.

const BAR_HEIGHT = 34;

export type Bar = { key: string; label: string; title: string; style: string; href?: string; icon?: string };

export type PropertyPeriod = {
  property: VisibleProperty;
  days: CalendarDay[];
  reservations: MonthReservation[];
  blocks: MonthBlock[];
};

/**
 * Reservas confirmadas e bloqueios do imóvel como faixas. A reserva vai do horário de check-in no dia da entrada
 * ao de check-out no dia da saída; o bloqueio cobre dias inteiros, começando depois de quem sai no primeiro deles.
 */
function segments(p: PropertyPeriod, withPropertyName: boolean, icons: Record<string, string>): Segment<Bar>[] {
  const prefix = withPropertyName ? `${p.property.name} · ` : "";
  const startAt = dayFraction(p.property.defaultCheckinTime);
  const endAt = dayFraction(p.property.defaultCheckoutTime);
  const reservations = p.reservations
    .filter((r) => !r.cancelled)
    .map((r): Segment<Bar> => {
      const label = r.customer?.name ?? `Reserva do ${r.channel}`;
      return {
        item: {
          key: `r${r.id}`,
          label: prefix + label,
          title: `${prefix}${label} · ${r.channel} · ${r.guests} ${r.guests === 1 ? "hóspede" : "hóspedes"}${r.grossAmountCents !== undefined ? ` · ${formatCurrency(r.grossAmountCents)}` : ""}`,
          style: CHANNEL_STYLE[r.channel] ?? OTHER_CHANNEL,
          href: `/reservas/${r.id}`,
          icon: icons[r.channel],
        },
        start: r.checkIn,
        end: r.checkOut,
        startAt,
        endAt,
      };
    });
  const blocks = p.blocks.map(
    (b): Segment<Bar> => ({
      item: { key: `b${b.id}`, label: prefix + (b.reason || "Bloqueio"), title: `${prefix}Bloqueio${b.reason ? `: ${b.reason}` : ""}`, style: BLOCK_STYLE },
      start: b.checkIn,
      end: b.checkOut,
      startAt: p.reservations.some((r) => !r.cancelled && r.checkOut === b.checkIn) ? endAt : 0,
    }),
  );
  return [...reservations, ...blocks];
}

function BarView({ placed, row, days }: { placed: Placed<Bar>; row: number; days: number }) {
  const { item, from, to } = placed;
  const className = [
    "my-[2px] flex h-[30px] min-w-0 items-center gap-1.5 overflow-hidden border px-1.5 text-xs font-semibold no-underline",
    item.style,
    placed.cutBefore ? "rounded-l-none border-l-0" : "rounded-l-xl",
    placed.cutAfter ? "rounded-r-none border-r-0" : "rounded-r-xl",
  ].join(" ");
  // A faixa ocupa a linha inteira da grade e se posiciona por porcentagem: começa e termina no meio dos dias.
  const style = { gridRow: row, gridColumn: "1 / -1", marginLeft: `${(from / days) * 100}%`, width: `${((to - from) / days) * 100}%` };
  const content = (
    <>
      {item.icon ? <ChannelIcon icon={item.icon} /> : null}
      <span className="truncate">{item.label}</span>
    </>
  );
  return item.href ? (
    <Link href={item.href} title={item.title} className={`${className} hover:brightness-95`} style={style}>
      {content}
    </Link>
  ) : (
    <div title={item.title} className={className} style={style}>
      {content}
    </div>
  );
}

function DayHead({ date, today }: { date: DateString; today: DateString }) {
  const weekend = weekday(date) === 0 || weekday(date) === 6;
  const isToday = date === today;
  return (
    <div
      className={`flex min-h-[52px] flex-col items-center justify-center border-l text-[13px] leading-4 ${weekend ? "bg-[#eceff5]" : ""} ${isToday ? "text-primary font-bold shadow-[inset_0_-3px_0_var(--primary)]" : "text-muted-foreground"}`}
    >
      <span>{WEEKDAY_LABELS[weekday(date)]}</span>
      <b>{Number(date.slice(8))}</b>
    </div>
  );
}

function PriceCell({ day, column, row }: { day: CalendarDay; column: number; row: number }) {
  return (
    <div
      className={`flex items-center justify-center text-[11px] tracking-tight whitespace-nowrap ${day.withAdjustment ? "text-primary font-bold underline decoration-2 underline-offset-[3px]" : "text-muted-foreground"}`}
      style={{ gridColumn: column, gridRow: row }}
      title={day.minimumStay ? `Estadia mínima de ${day.minimumStay} noites` : undefined}
    >
      {day.priceCents !== undefined ? formatCurrencyShort(day.priceCents) : null}
    </div>
  );
}

/** 7 dias ou quinzena: uma linha por imóvel, preço da noite abaixo das faixas. */
export function RowsBoard({ start, days, rows, today, icons }: { start: DateString; days: 7 | 14; rows: PropertyPeriod[]; today: DateString; icons: Record<string, string> }) {
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const columns = { gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` };
  return (
    <div className="bg-card overflow-x-auto rounded-2xl border shadow-sm">
      <div className={days === 7 ? "min-w-[640px]" : "min-w-[920px]"}>
        <div className="flex">
          <div className="text-muted-foreground flex w-[200px] flex-none items-center px-4 text-[13px]">Imóvel</div>
          <div className="grid min-w-0 flex-1" style={columns}>
            {dates.map((d) => (
              <DayHead key={d} date={d} today={today} />
            ))}
          </div>
        </div>
        {rows.map((p) => {
          const placed = placeSegments(segments(p, false, icons), start, days);
          const lanes = Math.max(1, ...placed.map((b) => b.lane + 1));
          const showPrice = p.days.some((d) => d.priceCents !== undefined);
          const rowsCount = lanes + (showPrice ? 1 : 0);
          return (
            <div key={p.property.id} className="flex border-t">
              <div className="flex w-[200px] flex-none flex-col justify-center gap-0.5 px-4 py-3">
                <b>{p.property.name}</b>
                <span className="text-muted-foreground text-[13px]">
                  {p.property.defaultCheckinTime} – {p.property.defaultCheckoutTime}
                </span>
              </div>
              <div className="grid min-w-0 flex-1" style={{ ...columns, gridTemplateRows: `repeat(${rowsCount}, ${BAR_HEIGHT}px)` }}>
                {dates.map((d, i) => (
                  <div key={d} className={`border-l ${weekday(d) === 0 || weekday(d) === 6 ? "bg-[#eceff5]" : ""}`} style={{ gridColumn: i + 1, gridRow: `1 / span ${rowsCount}` }} aria-hidden />
                ))}
                {placed.map((b) => (
                  <BarView key={b.item.key} placed={b} row={b.lane + 1} days={days} />
                ))}
                {showPrice ? p.days.map((d, i) => <PriceCell key={d.date} day={d} column={i + 1} row={lanes + 1} />) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Primeira segunda-feira em ou antes de `d`. */
export function weekStartOf(d: DateString): DateString {
  return addDays(d, -((weekday(d) + 6) % 7));
}

/** Mês: semanas de segunda a domingo. Com um imóvel só, mostra o preço de cada noite. */
export function MonthBoard({
  gridStart,
  weeks,
  monthNumber,
  today,
  rows,
  single,
  icons,
}: {
  gridStart: DateString;
  weeks: number;
  monthNumber: number;
  today: DateString;
  rows: PropertyPeriod[];
  single: boolean;
  icons: Record<string, string>;
}) {
  const all = rows.flatMap((p) => segments(p, !single, icons));
  const daysByDate = new Map(single ? (rows[0]?.days ?? []).map((d) => [d.date, d]) : []);
  return (
    <div className="bg-card overflow-hidden rounded-2xl border shadow-sm">
      <div className="text-muted-foreground grid grid-cols-7 border-b text-center text-xs font-semibold">
        {MONDAY_FIRST.map((day) => (
          <div key={day} className="py-2.5">
            {WEEKDAY_LABELS[day]}
          </div>
        ))}
      </div>
      {Array.from({ length: weeks }, (_, w) => {
        const weekStart = addDays(gridStart, w * 7);
        const placed = placeSegments(all, weekStart, 7);
        const lanes = Math.max(1, ...placed.map((b) => b.lane + 1));
        const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
        return (
          <div key={weekStart} className="grid grid-cols-7 border-b last:border-b-0" style={{ gridTemplateRows: `40px repeat(${lanes}, ${BAR_HEIGHT}px)` }}>
            {dates.map((d, i) => {
              const outside = Number(d.slice(5, 7)) !== monthNumber;
              const weekend = i >= 5;
              const day = daysByDate.get(d);
              return (
                <div
                  key={d}
                  className={`flex min-w-0 items-start justify-between gap-1 border-l px-1.5 py-1.5 text-[13px] first:border-l-0 ${outside ? "bg-[#f1f3f7] text-[#6a7385]" : weekend ? "bg-[#eceff5]" : ""}`}
                  style={{ gridColumn: i + 1, gridRow: `1 / span ${lanes + 1}` }}
                >
                  <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 font-semibold ${d === today ? "bg-primary text-primary-foreground" : ""}`}>{Number(d.slice(8))}</span>
                  {day?.priceCents !== undefined && !outside ? (
                    <span className={`text-[11px] tracking-tight whitespace-nowrap ${day.withAdjustment ? "text-primary font-bold underline decoration-2 underline-offset-[3px]" : "text-muted-foreground"}`}>{formatCurrencyShort(day.priceCents)}</span>
                  ) : null}
                </div>
              );
            })}
            {placed.map((b) => (
              <BarView key={`${weekStart}-${b.item.key}`} placed={b} row={b.lane + 2} days={7} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function Legend({ channels, icons, showPrices }: { channels: string[]; icons: Record<string, string>; showPrices: boolean }) {
  const swatch = (cls: string) => <span className={`size-3.5 rounded border ${cls}`} />;
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
      {channels.map((c) => (
        <span key={c} className="inline-flex items-center gap-1.5">
          <span className={`grid size-5 place-items-center rounded border ${CHANNEL_STYLE[c] ?? OTHER_CHANNEL}`}>
            <ChannelIcon icon={icons[c]} className="size-3" />
          </span>
          {c}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        {swatch(BLOCK_STYLE)} Bloqueio
      </span>
      {showPrices ? (
        <span>
          Números: preço da noite em R$. <b className="text-primary underline">Sublinhado</b> = ajuste de preço.
        </span>
      ) : null}
    </div>
  );
}

