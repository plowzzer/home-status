import { Banknote } from "lucide-react";
import type { Db } from "@/db/client";
import { Form } from "@/app/access/form";
import { registerPayoutAction } from "@/app/finance-actions/actions";
import { FormDrawer } from "@/components/form-drawer";
import type { Actor } from "@/lib/calendar/service";
import type { DateString } from "@/lib/domain/dates";
import { describeBalance } from "@/lib/domain/finance";
import { formatCurrency } from "@/lib/domain/money";
import { getReservationFinance } from "@/lib/finance/service";
import { NewEntry } from "../../financeiro/entry-drawers";
import { EntryList } from "../../financeiro/entry-list";
import { entryFormOptions } from "../../financeiro/form-options";
import { PayoutFields } from "../../financeiro/payout-fields";

/**
 * Pagamento de uma Reserva. Quem vê valores recebe o saldo (`balanceCents`);
 * os lançamentos e os atalhos só aparecem para quem acessa o Financeiro (o serviço decide).
 */
export function Payment({
  db,
  actor,
  reservationId,
  balanceCents,
  cancelled,
  today,
}: {
  db: Db;
  actor: Actor;
  reservationId: number;
  balanceCents: number;
  cancelled: boolean;
  today: DateString;
}) {
  const status = describeBalance(balanceCents, cancelled);
  const result = getReservationFinance(db, actor, reservationId);
  const finance = result.ok ? result.finance : null;
  const options = finance ? entryFormOptions(db, actor) : null;

  return (
    <section aria-labelledby="pagamento" className="flex flex-col gap-3">
      <h2 id="pagamento" className="font-bold">
        Pagamento
      </h2>
      <div className="bg-card flex flex-col gap-2 rounded-lg border p-4 text-sm">
        <p className="text-lg font-extrabold tracking-tight">
          {status.label}
          {status.amountCents === null ? "" : ` ${formatCurrency(status.amountCents)}`}
        </p>
        {finance ? (
          <p className="text-muted-foreground">
            {cancelled ? "Valor retido" : "Valor bruto"} {formatCurrency(finance.dueCents)} · recebido {formatCurrency(finance.receivedCents)} · taxa {formatCurrency(finance.feeCents)}
            {finance.refundedCents ? ` · devolvido ${formatCurrency(finance.refundedCents)}` : ""}
          </p>
        ) : null}
      </div>
      {finance && options ? (
        <>
          <div className="flex flex-wrap gap-2">
            <FormDrawer trigger={<><Banknote aria-hidden /> Recebi o repasse</>} title="Recebi o repasse" description="Lança a entrada e, se houver, a taxa da plataforma.">
              <Form action={registerPayoutAction.bind(null, reservationId)} buttonLabel="Lançar repasse">
                <PayoutFields today={today} balanceCents={balanceCents} cancelled={cancelled} />
              </Form>
            </FormDrawer>
            <NewEntry options={options} initial={{ date: today, direction: "out", reservationId }} lockedReservation label="Outro lançamento da reserva" variant="outline" />
          </div>
          {finance.entries.length > 0 ? <EntryList entries={finance.entries} options={options} showReservation={false} /> : null}
        </>
      ) : null}
    </section>
  );
}
