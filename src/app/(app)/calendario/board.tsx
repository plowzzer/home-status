import Link from "next/link";
import { addDays, weekday, type DateString } from "@/lib/domain/dates";
import { placeSegments, type Placed, type Segment } from "@/lib/domain/lanes";
import { formatCurrency } from "@/lib/domain/money";
import type { CalendarDay } from "@/lib/domain/calendar";
import type { MonthBlock, MonthReservation, VisibleProperty } from "@/lib/calendar/service";

// Desenho do calendário: faixas coloridas por canal, uma por reserva ou bloqueio, sobre uma grade de dias.
// A posição das faixas vem de lanes.ts (puro); aqui só se desenha.

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const BAR_HEIGHT = 34;

export const CHANNEL_STYLE: Record<string, string> = {
  Airbnb: "bg-[#fde4dc] text-[#8a2d12] border-[#f0b9a8]",
  Booking: "bg-[#dbe7fb] text-[#1d3f87] border-[#a9c0ec]",
  Direto: "bg-[#d9efe3] text-[#14573a] border-[#a6d3bb]",
};
export const OTHER_CHANNEL = "bg-[#e6f0fc] text-[#0f4a96] border-[#a9c0ec]";
export const BLOCK_STYLE = "text-[#394152] border-[#b5bccb] bg-[repeating-linear-gradient(135deg,#e9edf3,#e9edf3_6px,#f1f3f7_6px,#f1f3f7_12px)]";

export type Bar = { key: string; label: string; title: string; style: string; href?: string };

export type PropertyPeriod = {
  property: VisibleProperty;
  days: CalendarDay[];
  reservations: MonthReservation[];
  blocks: MonthBlock[];
};

/** Reservas confirmadas e bloqueios do imóvel, como faixas de noites. */
function segments(p: PropertyPeriod, withPropertyName: boolean): Segment<Bar>[] {
  const prefix = withPropertyName ? `${p.property.name} · ` : "";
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
        },
        start: r.checkIn,
        end: r.checkOut,
      };
    });
  const blocks = p.blocks.map(
    (b): Segment<Bar> => ({
      item: { key: `b${b.id}`, label: prefix + (b.reason || "Bloqueio"), title: `${prefix}Bloqueio${b.reason ? `: ${b.reason}` : ""}`, style: BLOCK_STYLE },
      start: b.checkIn,
      end: b.checkOut,
    }),
  );
  return [...reservations, ...blocks];
}

function BarView({ placed, rowOffset }: { placed: Placed<Bar>; rowOffset: number }) {
  const { item } = placed;
  const className = [
    "mx-[3px] my-[2px] block h-[30px] truncate border px-2.5 text-xs leading-[26px] font-semibold no-underline",
    item.style,
    placed.cutBefore ? "rounded-l-none border-l-0" : "rounded-l-xl",
    placed.cutAfter ? "rounded-r-none border-r-0" : "rounded-r-xl",
  ].join(" ");
  const style = { gridRow: placed.lane + rowOffset, gridColumn: `${placed.colStart} / ${placed.colEnd}` };
  return item.href ? (
    <Link href={item.href} title={item.title} className={`${className} hover:brightness-95`} style={style}>
      {item.label}
    </Link>
  ) : (
    <div title={item.title} className={className} style={style}>
      {item.label}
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
      <span>{WEEKDAYS[weekday(date)]}</span>
      <b>{Number(date.slice(8))}</b>
    </div>
  );
}

function PriceCell({ day, column, row }: { day: CalendarDay; column: number; row: number }) {
  return (
    <div
      className={`flex items-center justify-center text-xs ${day.withAdjustment ? "text-primary font-bold underline decoration-2 underline-offset-[3px]" : "text-muted-foreground"}`}
      style={{ gridColumn: column, gridRow: row }}
      title={day.minimumStay ? `Estadia mínima de ${day.minimumStay} noites` : undefined}
    >
      {day.priceCents !== undefined ? `R$ ${Math.round(day.priceCents / 100)}` : null}
    </div>
  );
}

/** Quinzena: uma linha por imóvel, 14 dias, preço da noite abaixo das faixas. */
export function FortnightBoard({ start, rows, today }: { start: DateString; rows: PropertyPeriod[]; today: DateString }) {
  const dates = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  return (
    <div className="bg-card overflow-x-auto rounded-2xl border shadow-sm">
      <div className="min-w-[920px]">
        <div className="flex">
          <div className="text-muted-foreground flex w-[200px] flex-none items-center px-4 text-[13px]">Imóvel</div>
          <div className="grid min-w-0 flex-1 grid-cols-14">
            {dates.map((d) => (
              <DayHead key={d} date={d} today={today} />
            ))}
          </div>
        </div>
        {rows.map((p) => {
          const placed = placeSegments(segments(p, false), start, 14);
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
              <div className="grid min-w-0 flex-1 grid-cols-14" style={{ gridTemplateRows: `repeat(${rowsCount}, ${BAR_HEIGHT}px)` }}>
                {dates.map((d, i) => (
                  <div key={d} className={`border-l ${weekday(d) === 0 || weekday(d) === 6 ? "bg-[#eceff5]" : ""}`} style={{ gridColumn: i + 1, gridRow: `1 / span ${rowsCount}` }} aria-hidden />
                ))}
                {placed.map((b) => (
                  <BarView key={b.item.key} placed={b} rowOffset={1} />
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
}: {
  gridStart: DateString;
  weeks: number;
  monthNumber: number;
  today: DateString;
  rows: PropertyPeriod[];
  single: boolean;
}) {
  const all = rows.flatMap((p) => segments(p, !single));
  const daysByDate = new Map(single ? (rows[0]?.days ?? []).map((d) => [d.date, d]) : []);
  return (
    <div className="bg-card overflow-hidden rounded-2xl border shadow-sm">
      <div className="text-muted-foreground grid grid-cols-7 border-b text-center text-xs font-semibold">
        {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((w) => (
          <div key={w} className="py-2.5">
            {w}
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
                  className={`flex items-start justify-between gap-1 border-l px-2 py-1.5 text-[13px] first:border-l-0 ${outside ? "bg-[#f1f3f7] text-[#6a7385]" : weekend ? "bg-[#eceff5]" : ""}`}
                  style={{ gridColumn: i + 1, gridRow: `1 / span ${lanes + 1}` }}
                >
                  <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 font-semibold ${d === today ? "bg-primary text-primary-foreground" : ""}`}>{Number(d.slice(8))}</span>
                  {day?.priceCents !== undefined && !outside ? (
                    <span className={`text-xs ${day.withAdjustment ? "text-primary font-bold underline decoration-2 underline-offset-[3px]" : "text-muted-foreground"}`}>R$ {Math.round(day.priceCents / 100)}</span>
                  ) : null}
                </div>
              );
            })}
            {placed.map((b) => (
              <BarView key={`${weekStart}-${b.item.key}`} placed={b} rowOffset={2} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function Legend({ channels, showPrices }: { channels: string[]; showPrices: boolean }) {
  const swatch = (cls: string) => <span className={`size-3.5 rounded border ${cls}`} />;
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
      {channels.map((c) => (
        <span key={c} className="inline-flex items-center gap-1.5">
          {swatch(CHANNEL_STYLE[c] ?? OTHER_CHANNEL)} {c}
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

