import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Ban, Plus } from "lucide-react";
import { getDb } from "@/db/client";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { channelsUsedBy } from "@/lib/domain/channels";
import { channelIconsByName, listProperties, periodCalendar, reservationChannels, todayOf } from "@/lib/calendar/service";
import { customerOptions } from "@/lib/customers/service";
import { addDays, daysInMonth, dateInMonth, formatPeriod, isDate, MONTH_NAMES, monthOfDate, parseMonth, formatMonth, shiftMonth, type DateString, type Month } from "@/lib/domain/dates";
import { NewReservation } from "../reservas/new-reservation";
import { Legend, MonthBoard, RowsBoard, weekStartOf } from "./board";
import { BlockDrawer, BlockList } from "./panels";
import { PageHeader } from "@/components/page-header";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const pill = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold whitespace-nowrap";
const pillOutline = `${pill} bg-card hover:bg-secondary`;

export default function Calendar({ searchParams }: PageProps<"/calendario">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type View = "semana" | "quinzena" | "mes";

const VIEW_LABELS: Record<View, string> = { semana: "7 dias", quinzena: "Quinzena", mes: "Mês" };
/** Dias das visões em linhas: ontem e os seguintes. */
const VIEW_DAYS = { semana: 7, quinzena: 14 } as const;
type Params = { view: View; from: DateString; month: Month; selected: number[] | "all" };

function href(p: Partial<Params> & Pick<Params, "view" | "from" | "month" | "selected">): string {
  const q = new URLSearchParams({ view: p.view });
  if (p.view === "mes") q.set("month", formatMonth(p.month));
  else q.set("from", p.from);
  if (p.selected !== "all") q.set("imoveis", p.selected.join(","));
  return `/calendario?${q}`;
}

async function Content({ searchParams }: Pick<PageProps<"/calendario">, "searchParams">) {
  const u = await requireAccess("calendar");
  const role = u.role as Role;
  const db = getDb();
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  const today = todayOf(new Date());
  const viewParam = param("view");
  const view: View = viewParam === "mes" || viewParam === "semana" ? viewParam : "quinzena";
  const fromParam = param("from");
  const from: DateString = fromParam && isDate(fromParam) ? fromParam : addDays(today, -1);
  const month = parseMonth(param("month")) ?? monthOfDate(today);

  const properties = listProperties(db, u);
  if (properties.length === 0) {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <PageHeader title="Calendário" trail={[{ label: "Calendário" }]} />
        <p className="text-muted-foreground">
          {can(role, "property", "write") ? (
            <>
              Cadastre um imóvel em <Link className="text-primary font-semibold underline" href="/imoveis">Imóveis e preços</Link> para começar.
            </>
          ) : (
            "Nenhum imóvel liberado para você ainda. Peça ao Dono."
          )}
        </p>
      </div>
    );
  }

  // O calendário é da conta toda: sem filtro, todos os imóveis. O filtro (vários imóveis) só esconde linhas.
  const idsParam = (param("imoveis") ?? "").split(",").map(Number).filter((n) => properties.some((i) => i.id === n));
  const selected: number[] | "all" = idsParam.length === 0 || idsParam.length === properties.length ? "all" : idsParam;
  const shown = selected === "all" ? properties : properties.filter((i) => selected.includes(i.id));

  // Janela de datas: 7 ou 14 dias, ou as semanas inteiras que cobrem o mês.
  let start: DateString;
  let end: DateString;
  let weeks = 0;
  if (view !== "mes") {
    start = from;
    end = addDays(from, VIEW_DAYS[view]);
  } else {
    start = weekStartOf(dateInMonth(month, 1));
    const last = dateInMonth(month, daysInMonth(month.year, month.month));
    weeks = Math.ceil((Math.round((Date.parse(last) - Date.parse(start)) / 86_400_000) + 1) / 7);
    end = addDays(start, weeks * 7);
  }
  const period = periodCalendar(db, u, shown.map((i) => i.id), start, end, new Date(), true);
  const rows = period.properties.sort((a, b) => shown.findIndex((i) => i.id === a.property.id) - shown.findIndex((i) => i.id === b.property.id));

  const canBlock = can(role, "calendar", "write");
  const canReserve = can(role, "reservation", "write");
  const channels = reservationChannels(db);
  const icons = channelIconsByName(db);
  // A legenda mostra os canais que algum imóvel exibido usa, mais os das reservas que aparecem.
  const legend = [
    ...new Set([
      ...channelsUsedBy(channels, shown.map((p) => p.id)).map((c) => c.name),
      ...rows.flatMap((r) => r.reservations.filter((x) => !x.cancelled).map((x) => x.channel)),
    ]),
  ];
  const showPrices = can(role, "prices", "read") && (view !== "mes" || rows.length === 1);

  const base = { selected, from, month } as const;
  const previous = view === "mes" ? href({ ...base, view, month: shiftMonth(month, -1) }) : href({ ...base, view, from: addDays(from, -VIEW_DAYS[view]) });
  const next = view === "mes" ? href({ ...base, view, month: shiftMonth(month, 1) }) : href({ ...base, view, from: addDays(from, VIEW_DAYS[view]) });
  const current = view === "mes" ? href({ ...base, view, month: monthOfDate(today) }) : href({ ...base, view, from: addDays(today, -1) });
  const label = view === "mes" ? `${MONTH_NAMES[month.month - 1]} de ${month.year}` : formatPeriod(start, addDays(end, -1));

  const toggle = (id: number): number[] | "all" => {
    const now = selected === "all" ? properties.map((i) => i.id) : selected;
    if (now.includes(id) && now.length === 1) return now;
    const after = now.includes(id) ? now.filter((n) => n !== id) : [...now, id];
    return after.length === properties.length ? "all" : after;
  };

  const blocks = rows.flatMap((r) => r.blocks.map((b) => ({ ...b, propertyName: r.property.name })));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Calendário"
        trail={[{ label: "Calendário" }]}
        description={can(role, "prices", "read") ? "Reservas, bloqueios e preços de todos os imóveis." : "Reservas e bloqueios de todos os imóveis."}
        actions={[
          canBlock && {
            label: "Bloquear datas",
            icon: <Ban aria-hidden />,
            element: <BlockDrawer properties={properties} currentProperty={shown.length === 1 ? shown[0].id : undefined} />,
          },
          canReserve && {
            label: "Nova reserva",
            icon: <Plus aria-hidden />,
            element: (
              <NewReservation
              properties={properties}
              channels={channels}
              customers={can(role, "customer", "read") ? customerOptions(db, u) : []}
              currentProperty={shown.length === 1 ? shown[0].id : undefined}
              canSeeAmounts={can(role, "reservation_amounts", "read")}
              canPickCustomer={can(role, "customer", "read")}
              canCreateCustomer={can(role, "customer", "write")}
              canAddNote={can(role, "note", "write")}
            />
            ),
          },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link aria-label="Período anterior" href={previous} className={`${pillOutline} min-w-11 px-0`}>
          <ChevronLeft aria-hidden className="size-4" />
        </Link>
        <Link aria-label="Próximo período" href={next} className={`${pillOutline} min-w-11 px-0`}>
          <ChevronRight aria-hidden className="size-4" />
        </Link>
        <b className="mx-2 text-[17px] first-letter:uppercase">{label}</b>
        <Link href={current} className={pillOutline}>
          Hoje
        </Link>
        <span className="flex-1" />
        <div className="bg-card flex gap-0.5 rounded-full border p-[3px]" role="group" aria-label="Visão">
          {(["semana", "quinzena", "mes"] as const).map((v) => (
            <Link
              key={v}
              href={href({ ...base, view: v })}
              aria-current={v === view ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-[18px] font-semibold ${v === view ? "bg-[#e6f0fc] font-bold text-[#0f4a96]" : ""}`}
            >
              {VIEW_LABELS[v]}
            </Link>
          ))}
        </div>
      </div>

      {properties.length > 1 ? (
        <nav aria-label="Imóveis exibidos" className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-[13px]">Imóveis exibidos ·</span>
          {[{ id: 0, name: "Todos os imóveis" }, ...properties].map((i) => {
            const on = i.id === 0 ? selected === "all" : selected === "all" || selected.includes(i.id);
            const target = i.id === 0 ? "all" : toggle(i.id);
            return (
              <Link
                key={i.id}
                href={href({ ...base, view, selected: target })}
                aria-pressed={on}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold ${on ? "border-primary bg-[#e6f0fc] text-[#0f4a96] shadow-[inset_0_0_0_1px_var(--primary)]" : "bg-card"}`}
              >
                {i.name}
              </Link>
            );
          })}
        </nav>
      ) : null}

      <Legend channels={legend} icons={icons} showPrices={showPrices} />

      {view !== "mes" ? (
        <RowsBoard start={start} days={VIEW_DAYS[view]} rows={rows} today={today} icons={icons} />
      ) : (
        <MonthBoard gridStart={start} weeks={weeks} monthNumber={month.month} today={today} rows={rows} single={rows.length === 1 && showPrices} icons={icons} />
      )}

      {canBlock ? <BlockList blocks={blocks} /> : null}
    </div>
  );
}
