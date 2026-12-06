import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { customerOptions } from "@/lib/customers/service";
import { monthCalendar, timeline, listChannels, listProperties } from "@/lib/calendar/service";
import { shiftMonth, isDate, todayIn, monthOfDate, parseMonth, formatMonth, type DateString, type Month } from "@/lib/domain/dates";
import { MonthGrid } from "./month-grid";
import { Timeline } from "./timeline";
import { MonthLists, Panels, type Abilities } from "./panels";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default function Calendar({ searchParams }: PageProps<"/calendario">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function href(month: Month, property: number | "all", day?: DateString): string {
  const p = new URLSearchParams({ month: formatMonth(month), property: String(property) });
  if (day) p.set("day", day);
  return `/calendario?${p}`;
}

async function Content({ searchParams }: Pick<PageProps<"/calendario">, "searchParams">) {
  const u = await requireAccess("calendar");
  const role = u.role as Role;
  const db = getDb();
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  const today = todayIn(process.env.TZ ?? "America/Sao_Paulo");
  const dayParam = param("day") && isDate(param("day")!) ? param("day")! : undefined;
  const month = parseMonth(param("month")) ?? (dayParam ? monthOfDate(dayParam) : monthOfDate(today));

  const properties = listProperties(db, u);
  if (properties.length === 0) {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">Calendário</h1>
        <p className="text-muted-foreground">
          {can(role, "property", "write") ? (
            <>
              Cadastre um imóvel em <Link className="text-primary font-semibold underline" href="/imoveis">Imóveis</Link> para começar.
            </>
          ) : (
            "Nenhum imóvel liberado para você ainda. Peça ao Dono."
          )}
        </p>
      </div>
    );
  }

  const all = param("property") === "all";
  const chosen = properties.find((i) => i.id === Number(param("property"))) ?? properties[0];
  const abilities: Abilities = {
    reserve: can(role, "reservation", "write"),
    block: can(role, "calendar", "write"),
    adjust: can(role, "prices", "write"),
    canSeeAmounts: can(role, "reservation_amounts", "read"),
    pickCustomer: can(role, "customer", "read"),
    createCustomer: can(role, "customer", "write"),
  };
  const channels = listChannels(db);
  const customers = abilities.reserve ? customerOptions(db, u) : [];
  const target: number | "all" = all ? "all" : chosen.id;
  const unique = all ? null : monthCalendar(db, u, chosen.id, month);
  const several = all ? timeline(db, u, properties.map((i) => i.id), month) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight capitalize">
          {MONTH_NAMES[month.month - 1]} {month.year}
        </h1>
        <nav aria-label="Mês" className="flex gap-1">
          <Link aria-label="Mês anterior" className={buttonVariants({ variant: "outline", size: "icon" })} href={href(shiftMonth(month, -1), target)}>
            <ChevronLeft aria-hidden />
          </Link>
          <Link className={buttonVariants({ variant: "outline" })} href={href(monthOfDate(today), target)}>
            Hoje
          </Link>
          <Link aria-label="Próximo mês" className={buttonVariants({ variant: "outline", size: "icon" })} href={href(shiftMonth(month, 1), target)}>
            <ChevronRight aria-hidden />
          </Link>
        </nav>
      </div>

      <nav aria-label="Imóveis" className="flex flex-wrap gap-2">
        {properties.length > 1 ? (
          <Link
            href={href(month, "all")}
            aria-current={all ? "page" : undefined}
            className={buttonVariants({ variant: all ? "default" : "outline" })}
          >
            Todos lado a lado
          </Link>
        ) : null}
        {properties.map((i) => (
          <Link
            key={i.id}
            href={href(month, i.id)}
            aria-current={!all && i.id === chosen.id ? "page" : undefined}
            className={buttonVariants({ variant: !all && i.id === chosen.id ? "default" : "outline" })}
          >
            {i.name}
          </Link>
        ))}
      </nav>

      {several ? (
        <Timeline
          rows={several.properties.map((l) => ({ id: l.property.id, name: l.property.name, days: l.days }))}
          today={today}
          dayHref={(id, d) => href(month, id, d)}
        />
      ) : unique && unique.ok ? (
        <>
          <MonthGrid
            days={unique.days}
            reservations={unique.reservations}
            blocks={unique.blocks}
            today={today}
            selected={dayParam}
            dayHref={(d) => href(month, chosen.id, d)}
          />
          <MonthLists reservations={unique.reservations} blocks={unique.blocks} adjustments={unique.adjustments} abilities={abilities} />
        </>
      ) : null}

      {abilities.reserve || abilities.block || abilities.adjust ? (
        <Panels properties={properties} currentProperty={chosen.id} channels={channels} customers={customers} day={dayParam} reservationCount={unique?.ok ? unique.reservations.length : 0} abilities={abilities} />
      ) : null}
    </div>
  );
}
