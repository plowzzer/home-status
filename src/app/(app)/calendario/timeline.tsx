import Link from "next/link";
import type { DateString } from "@/lib/domain/dates";
import type { CalendarDay } from "@/lib/domain/calendar";

export function Timeline({
  rows,
  today,
  dayHref,
}: {
  rows: { id: number; name: string; days: CalendarDay[] }[];
  today: DateString;
  dayHref: (propertyId: number, d: DateString) => string;
}) {
  const days = rows[0]?.days ?? [];
  return (
    <div className="bg-card overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="bg-card sticky left-0 z-10 min-w-36 border-r border-b px-3 py-2 text-left font-semibold">Imóvel</th>
            {days.map((d) => (
              <th key={d.date} className={`border-b px-0 py-2 text-center font-semibold ${d.date === today ? "text-primary" : "text-muted-foreground"}`}>
                {Number(d.date.slice(8))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <th scope="row" className="bg-card sticky left-0 z-10 border-r border-b px-3 py-2 text-left font-semibold">
                {l.name}
              </th>
              {l.days.map((d) => (
                <td key={d.date} className="border-b p-0">
                  <Link
                    href={dayHref(l.id, d.date)}
                    aria-label={`${l.name}, dia ${Number(d.date.slice(8))}, ${d.night ? (d.night.type === "reservation" ? "reservado" : "bloqueado") : "livre"}`}
                    className={[
                      "block h-9 min-w-6 border-r transition-opacity hover:opacity-70",
                      d.night?.type === "reservation" ? "bg-primary" : d.night?.type === "block" ? "bg-foreground/40" : "",
                    ].join(" ")}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
