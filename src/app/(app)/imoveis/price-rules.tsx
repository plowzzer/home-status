import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { Form } from "@/app/access/form";
import { changePriceRuleAction, createPriceRuleAction, endPriceRuleAction } from "@/app/calendar-actions/actions";
import { FormDrawer } from "@/components/form-drawer";
import { Field, TextInput } from "@/components/ui/field";
import { formatDateBr } from "@/lib/domain/dates";
import { describeDays, describeRule, describeValue, ruleNightPrice } from "@/lib/domain/price-rules";
import { formatCurrency } from "@/lib/domain/money";
import type { PriceRuleView, RuleVersionView } from "@/lib/pricing/service";
import { RuleFields, type RuleDefaults } from "./rule-fields";

const centsToField = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

function defaultsOf(v: RuleVersionView): RuleDefaults {
  return { weekdays: v.weekdays, kind: v.kind, value: v.kind === "percent" ? String(v.value) : centsToField(v.value) };
}

/** Regras de preço de um imóvel: valor vigente, mudanças agendadas e os formulários em painel lateral. */
export function PriceRules({ propertyId, basePriceCents, today, rules }: { propertyId: number; basePriceCents: number; today: string; rules: PriceRuleView[] }) {
  return (
    <section aria-label="Regras de preço" className="flex flex-col gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-sm font-bold">Regras de preço</h2>
        <FormDrawer
          trigger={<><Plus aria-hidden /> Nova regra</>}
          title="Nova regra de preço"
          description="Muda o preço da noite em certos dias da semana. Um ajuste de preço de uma data continua valendo por cima."
          variant="outline"
          size="sm"
        >
          <Form action={createPriceRuleAction.bind(null, propertyId)} buttonLabel="Criar regra">
            <RuleFields basePriceCents={basePriceCents} today={today} />
          </Form>
        </FormDrawer>
      </div>
      {rules.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhuma regra: vale o preço-base nos dias sem ajuste.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rules.map((r) => {
            // O formulário de alterar parte do que vale (ou, se ainda não começou, do que vai valer).
            const basis = r.current ?? r.scheduled.find((v) => !v.ended)!;
            return (
              <li key={r.id} className="flex flex-col gap-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-[14rem] flex-1">
                    {r.current ? (
                      <>
                        <b>{describeRule(r.current)}</b>
                        {r.current.kind === "percent" ? <span className="text-muted-foreground"> · {formatCurrency(ruleNightPrice(r.current, basePriceCents))} a noite</span> : null}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Ainda não vale</span>
                    )}
                  </span>
                  <FormDrawer trigger={<><Pencil aria-hidden /> Alterar a partir de…</>} title="Alterar regra de preço" description="Guarda uma nova versão da regra. O que vale hoje continua valendo até a data." variant="outline" size="sm">
                    <Form action={changePriceRuleAction.bind(null, r.id)} buttonLabel="Alterar regra">
                      <RuleFields basePriceCents={basePriceCents} today={today} defaults={defaultsOf(basis)} />
                    </Form>
                  </FormDrawer>
                  {r.scheduled.some((v) => v.ended) ? null : (
                    <FormDrawer trigger={<><Trash2 aria-hidden /> Remover…</>} title="Remover regra de preço" description={`Remove “${describeRule(basis)}”. Reservas já lançadas não mudam.`} variant="ghost" size="sm">
                      <Form action={endPriceRuleAction.bind(null, r.id)} buttonLabel="Remover regra">
                        <Field label="Deixa de valer a partir de" hint="Hoje ou depois. Até lá, a regra continua valendo.">
                          <TextInput name="from" type="date" min={today} defaultValue={today} required />
                        </Field>
                      </Form>
                    </FormDrawer>
                  )}
                </div>
                {r.scheduled.map((v) => (
                  <p key={`${v.effectiveFrom}-${v.ended}-${v.value}-${v.weekdays.join()}`} className="text-muted-foreground flex items-center gap-1.5">
                    <CalendarClock aria-hidden className="size-4 shrink-0" />
                    {v.ended
                      ? `Deixa de valer em ${formatDateBr(v.effectiveFrom)}`
                      : `A partir de ${formatDateBr(v.effectiveFrom)}: ${describeDays(v.weekdays)} · ${describeValue(v)}${v.kind === "percent" ? ` · ${formatCurrency(ruleNightPrice(v, basePriceCents))} a noite` : ""}`}
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
