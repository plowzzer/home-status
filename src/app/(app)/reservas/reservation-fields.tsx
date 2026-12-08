"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { previewReservationAction } from "@/app/calendar-actions/actions";
import { ChannelIcon } from "@/components/channel-icon";
import { channelClass } from "@/components/channel-style";
import { channelsUsedBy } from "@/lib/domain/channels";
import { NumberField } from "@/components/number-field";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import type { ReservationChannel, ReservationPreview } from "@/lib/calendar/service";
import { installmentsTotal, monthlyInstallments } from "@/lib/domain/installments";
import { formatCurrency, parseCurrency } from "@/lib/domain/money";
import { formatShortPeriod } from "@/lib/domain/reservation-summary";
import { MoneyInput } from "@/components/money-input";

type Preview = ReservationPreview | { error: string };

/**
 * Os campos da Nova reserva com o Resumo ao lado do que se digita: noites, valor bruto sugerido pelo calendário
 * e se as datas estão livres. O cliente e a anotação entram prontos (`customerSlot`, `noteSlot`).
 */
export function ReservationFields({
  properties,
  channels,
  currentProperty,
  canSeeAmounts,
  customerSlot,
  noteSlot,
}: {
  properties: { id: number; name: string }[];
  channels: ReservationChannel[];
  currentProperty?: number;
  canSeeAmounts: boolean;
  customerSlot: ReactNode;
  noteSlot: ReactNode;
}) {
  const [property, setProperty] = useState(String(currentProperty ?? properties[0]?.id ?? ""));
  const [picked, setChannel] = useState("");
  // Só os canais do imóvel escolhido; ao trocar de imóvel, um canal que ele não usa dá lugar ao primeiro da lista.
  const available = channelsUsedBy(channels, [Number(property)]);
  const channel = available.some((c) => String(c.id) === picked) ? picked : String(available[0]?.id ?? "");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [amount, setAmount] = useState("");
  const [isMonthly, setMonthlyOn] = useState(false);
  const [monthly, setMonthly] = useState("");
  const [result, setResult] = useState<{ key: string; data: Preview } | null>(null);

  const wrongOrder = checkIn !== "" && checkOut !== "" && checkOut <= checkIn;
  const ready = checkIn !== "" && checkOut !== "" && !wrongOrder;
  const key = `${property}|${checkIn}|${checkOut}`;

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    previewReservationAction(Number(property), checkIn, checkOut).then((data) => {
      if (!stale) setResult({ key, data });
    });
    return () => {
      stale = true;
    };
  }, [ready, key, property, checkIn, checkOut]);

  // O resultado só vale para as datas e o imóvel de agora; enquanto chega o novo, não mostra o velho.
  const data = ready && result?.key === key ? result.data : null;
  const preview = data && !("error" in data) ? data : null;
  const typed = amount.trim() === "" ? null : parseCurrency(amount);
  const monthlyCents = parseCurrency(monthly);
  const installments = isMonthly && ready && monthlyCents ? monthlyInstallments(checkIn, checkOut, monthlyCents) : [];
  const grossCents = isMonthly ? (installments.length ? installmentsTotal(installments) : null) : typed ?? preview?.suggestion?.totalCents ?? null;
  const suggestionText = preview?.suggestion
    ? preview.suggestion.perNightCents !== null
      ? `${preview.nights} ${preview.nights === 1 ? "noite" : "noites"} × ${formatCurrency(preview.suggestion.perNightCents)}`
      : `${preview.nights} noites, somando o preço de cada uma`
    : null;
  const channelName = channels.find((c) => String(c.id) === channel)?.name ?? "";
  const propertyName = properties.find((p) => String(p.id) === property)?.name ?? "";

  return (
    <>
      <Field label="Imóvel">
        <SelectInput name="property" value={property} onChange={(e) => setProperty(e.target.value)}>
          {properties.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </SelectInput>
      </Field>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-semibold">Canal</legend>
        <div className="flex flex-wrap gap-2">
          {available.map((c) => {
            const on = String(c.id) === channel;
            return (
              <label
                key={c.id}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-5 text-sm font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-ring/40 ${
                  on ? `${channelClass(c.icon)} shadow-[inset_0_0_0_1px_var(--primary)]` : "bg-card"
                }`}
              >
                <input type="radio" name="channel" value={c.id} checked={on} onChange={() => setChannel(String(c.id))} className="sr-only" />
                <ChannelIcon icon={c.icon} className="size-4" />
                {c.name}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Entrada">
          <TextInput name="checkIn" type="date" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
        </Field>
        <Field label="Saída">
          <TextInput name="checkOut" type="date" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        </Field>
      </div>
      <p className="text-muted-foreground -mt-2 text-xs">A saída não ocupa a noite: outra reserva pode entrar no mesmo dia.</p>

      <div className="grid grid-cols-2 gap-3">
        <NumberField name="guests" label="Hóspedes" min={1} max={99} defaultValue={2} required />
        {canSeeAmounts && isMonthly ? (
          <Field label="Valor do mês (R$)">
            <MoneyInput name="monthly" required value={monthly} onChange={(e) => setMonthly(e.target.value)} />
          </Field>
        ) : canSeeAmounts ? (
          <Field label="Valor bruto (R$)">
            <MoneyInput name="amount" optional value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={preview?.suggestion ? formatCurrency(preview.suggestion.totalCents) : "sugerido"} />
          </Field>
        ) : null}
      </div>
      {canSeeAmounts && !isMonthly ? (
        <p className="text-muted-foreground -mt-2 text-xs">
          {suggestionText ? `Sugerido pelo calendário: ${suggestionText}. Você pode digitar o valor real da reserva.` : "Em branco: usa o preço do calendário."}
        </p>
      ) : null}

      {canSeeAmounts ? (
        <label className="flex items-start gap-2 text-sm font-semibold">
          <input type="checkbox" name="is_monthly" checked={isMonthly} onChange={(e) => setMonthlyOn(e.target.checked)} className="mt-0.5 size-4" />
          <span>
            Pagamento mensal
            <span className="text-muted-foreground block text-xs font-normal">
              Uma parcela por mês: a primeira vence na entrada, as outras no mesmo dia. Dá para ajustar depois, na reserva.
            </span>
          </span>
        </label>
      ) : null}

      <Field label="Código da reserva (opcional)" hint="O código que o canal mostra, como o HM… do Airbnb.">
        <TextInput name="external_code" maxLength={60} autoComplete="off" />
      </Field>

      {customerSlot}
      {noteSlot}

      <section aria-labelledby="resumo" className="bg-muted flex flex-col gap-2 rounded-2xl p-4 text-sm">
        <h3 id="resumo" className="font-bold">
          Resumo
        </h3>
        <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Imóvel</dt>
          <dd className="font-semibold">{propertyName}</dd>
          <dt className="text-muted-foreground">Canal</dt>
          <dd className="font-semibold">{channelName}</dd>
          <dt className="text-muted-foreground">Período</dt>
          <dd className="font-semibold">{ready ? formatShortPeriod(checkIn, checkOut) : "—"}</dd>
          <dt className="text-muted-foreground">Noites</dt>
          <dd className="font-semibold">{preview ? preview.nights : "—"}</dd>
          {canSeeAmounts ? (
            <>
              <dt className="text-muted-foreground">Valor bruto</dt>
              <dd className="font-semibold">{grossCents !== null ? formatCurrency(grossCents) : "—"}</dd>
              {installments.length ? (
                <>
                  <dt className="text-muted-foreground">Parcelas</dt>
                  <dd className="font-semibold">
                    {installments.length} de {formatCurrency(installments[0].amountCents)}
                  </dd>
                </>
              ) : null}
            </>
          ) : null}
        </dl>
        <div role="status" aria-live="polite">
          {wrongOrder ? (
            <Status tone="error">A saída precisa ser depois da entrada.</Status>
          ) : !ready ? (
            <p className="text-muted-foreground">Informe a entrada e a saída para conferir as datas.</p>
          ) : data === null ? (
            <p className="text-muted-foreground">Conferindo as datas…</p>
          ) : "error" in data ? (
            <Status tone="error">{data.error}</Status>
          ) : data.free ? (
            <Status tone="ok">Datas livres: sem conflito com outras reservas ou bloqueios.</Status>
          ) : (
            <Status tone="error">{data.conflict}</Status>
          )}
          {preview?.minimumStay ? <Status tone="warn">Nessa data a estadia mínima é de {preview.minimumStay} noites.</Status> : null}
        </div>
      </section>
    </>
  );
}

function Status({ tone, children }: { tone: "ok" | "error" | "warn"; children: ReactNode }) {
  const Icon = tone === "ok" ? CircleCheck : tone === "error" ? CircleAlert : TriangleAlert;
  const color = tone === "ok" ? "text-[#006c10]" : tone === "error" ? "text-destructive" : "text-[#b4400a]";
  return (
    <p className={`flex items-start gap-2 font-semibold ${color}`}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" /> {children}
    </p>
  );
}
