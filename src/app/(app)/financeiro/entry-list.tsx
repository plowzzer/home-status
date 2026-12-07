import Link from "next/link";
import { formatDateBr } from "@/lib/domain/dates";
import { formatCurrency } from "@/lib/domain/money";
import type { Entry } from "@/lib/finance/service";
import type { EntryFormOptions } from "./entry-fields";
import { EditEntry } from "./entry-drawers";

/** Lançamentos em linhas. Na tela da própria Reserva, `showReservation` fica desligado. */
export function EntryList({ entries, options, showReservation = true }: { entries: Entry[]; options: EntryFormOptions; showReservation?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {entries.map((e) => (
        <li key={e.id} className="bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border p-3 text-sm">
          <div className="min-w-0 flex-1 basis-52">
            <p className="font-semibold">
              {formatDateBr(e.date)} · {e.category.name}
            </p>
            {showReservation ? (
              <p className="text-muted-foreground">
                {e.property?.name ?? "Geral"}
                {e.reservation ? (
                  <>
                    {" · "}
                    <Link href={`/reservas/${e.reservation.id}`} className="text-primary underline">
                      Reserva de {formatDateBr(e.reservation.checkIn)}
                      {e.reservation.customer ? ` (${e.reservation.customer})` : ""}
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
            {e.note ? <p className="text-muted-foreground break-words">{e.note}</p> : null}
          </div>
          <p className={`font-bold tabular-nums ${e.direction === "in" ? "text-[#006c10]" : ""}`}>
            <span className="sr-only">{e.direction === "in" ? "Entrada de " : "Saída de "}</span>
            <span aria-hidden>{e.direction === "in" ? "+ " : "− "}</span>
            {formatCurrency(e.amountCents)}
          </p>
          <EditEntry options={options} entry={e} />
        </li>
      ))}
    </ul>
  );
}
