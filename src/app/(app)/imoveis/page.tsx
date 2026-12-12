import { Suspense } from "react";
import Link from "next/link";
import { Bath, Bed, BedDouble, ClipboardList, Home, Users, Pencil, Plus, Power, PowerOff, Tag, Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { FormDrawer } from "@/components/form-drawer";
import { NumberField } from "@/components/number-field";
import { createAdjustmentAction, createPropertyAction, removeAdjustmentAction, togglePropertyAction, updatePropertyAction } from "@/app/calendar-actions/actions";
import { can, type Role } from "@/lib/access/policies";
import { listAdjustments, listingsByProperty, listProperties, reservationChannels, todayOf, type ReservationChannel, type VisibleProperty } from "@/lib/calendar/service";
import { ChannelIcon } from "@/components/channel-icon";
import { listPriceRules, type PriceRuleView } from "@/lib/pricing/service";
import { coversByProperty } from "@/lib/photos/service";
import { getSheet } from "@/lib/property-sheet/service";
import { formatCount, type SheetInfo } from "@/lib/domain/property-sheet";
import { PriceRules } from "./price-rules";
import { hasListings } from "@/lib/domain/external-ids";
import { Listings } from "@/components/listings";
import { requireAccess } from "@/lib/access/session";
import { centsToField, formatCurrency } from "@/lib/domain/money";
import type { Adjustment } from "@/lib/domain/prices";
import { formatDateBr, addDays } from "@/lib/domain/dates";
import { PageHeader } from "@/components/page-header";
import { MoneyInput } from "@/components/money-input";
import { DateInput } from "@/components/date-input";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Properties() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

function PropertyFields({ i, withPrice, channels, listings = {} }: { i?: VisibleProperty; withPrice: boolean; channels: ReservationChannel[]; listings?: Record<number, string> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Nome">
          <TextInput name="name" defaultValue={i?.name} required maxLength={120} />
        </Field>
      </div>
      <Field label="Check-in padrão">
        <TextInput name="checkin" type="time" defaultValue={i?.defaultCheckinTime ?? "15:00"} required />
      </Field>
      <Field label="Check-out padrão">
        <TextInput name="checkout" type="time" defaultValue={i?.defaultCheckoutTime ?? "11:00"} required />
      </Field>
      {withPrice ? (
        <Field label="Preço-base da noite (R$)" hint="Vale quando nenhum ajuste de preço nem regra se aplica.">
          <MoneyInput name="price" defaultValue={i?.basePriceCents ? centsToField(i.basePriceCents) : ""} required />
        </Field>
      ) : null}
      <fieldset className="flex flex-col gap-2 sm:col-span-2">
        <legend className="mb-1 text-sm font-semibold">Canais deste imóvel</legend>
        <input type="hidden" name="has_channels" value="1" />
        {channels.map((c) => (
          <label key={c.id} className="flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" name="channel" value={c.id} defaultChecked={!i || !c.offIn.includes(i.id)} className="size-4" />
            <ChannelIcon icon={c.icon} className="size-4" />
            {c.name}
          </label>
        ))}
      </fieldset>
      {channels.filter((c) => hasListings(c.icon) || listings[c.id]).map((c) => (
        <div key={c.id} className="sm:col-span-2">
          <Field label={`ID do anúncio no ${c.name} (opcional)`} hint={c.icon === "airbnb" ? "O número depois de /rooms/. Pode colar o endereço inteiro." : undefined}>
            <TextInput name={`listing:${c.id}`} defaultValue={listings[c.id] ?? ""} autoComplete="off" />
          </Field>
        </div>
      ))}
    </div>
  );
}

function Adjustments({ propertyId, canEdit, adjustments }: { propertyId: number; canEdit: boolean; adjustments: Adjustment[] }) {
  return (
    <section aria-label="Ajustes de preço" className="flex flex-col gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-sm font-bold">Ajustes de preço</h2>
        {canEdit ? (
          <FormDrawer trigger={<><Tag aria-hidden /> Novo ajuste</>} title="Novo ajuste de preço" description="Muda o preço da noite (e, se quiser, a estadia mínima) num período. Aparece sublinhado no calendário." variant="outline" size="sm">
            <Form action={createAdjustmentAction} buttonLabel="Adicionar ajuste">
              <input type="hidden" name="property" value={propertyId} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="De (primeira noite)">
                  <DateInput name="first" required />
                </Field>
                <Field label="Até (última noite)">
                  <DateInput name="last" required />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Preço da noite (R$)">
                  <MoneyInput name="price" required />
                </Field>
                <NumberField name="minimum" label="Estadia mínima (noites)" hint="Opcional." min={1} />
              </div>
            </Form>
          </FormDrawer>
        ) : null}
      </div>
      {adjustments.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhum ajuste: vale o preço-base em todas as noites.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {adjustments.map((a) => {
            const last = addDays(a.end, -1);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="min-w-0 flex-1">
                  <b>{last === a.start ? formatDateBr(a.start) : `${formatDateBr(a.start)} a ${formatDateBr(last)}`}</b>
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatCurrency(a.priceCents)} a noite{a.minimumStay ? ` · mínimo ${a.minimumStay} noites` : ""}
                  </span>
                </span>
                {canEdit ? (
                  <form action={removeAdjustmentAction.bind(null, a.id)}>
                    <Button type="submit" variant="ghost" size="sm">
                      <Trash2 aria-hidden /> Remover
                    </Button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const COUNTS = [
  { field: "maxGuests", icon: Users, one: "hóspede", many: "hóspedes" },
  { field: "bedrooms", icon: BedDouble, one: "quarto", many: "quartos" },
  { field: "beds", icon: Bed, one: "cama", many: "camas" },
  { field: "bathrooms", icon: Bath, one: "banheiro", many: "banheiros" },
] as const;

/** O básico da Ficha do imóvel: tipo, endereço e totais. Só aparece o que foi preenchido. */
function Basics({ info }: { info: SheetInfo }) {
  const place = [info.propertyType, info.address].filter(Boolean).join(" · ");
  const counts = COUNTS.flatMap((c) => {
    const n = info[c.field];
    return n === null ? [] : [{ ...c, label: `${formatCount(n)} ${n === 1 ? c.one : c.many}` }];
  });
  if (!place && counts.length === 0) return <p className="text-muted-foreground text-sm">Informações básicas ainda não preenchidas na ficha.</p>;
  return (
    <div className="flex flex-col gap-2 text-sm">
      {place ? <p className="break-words">{place}</p> : null}
      {counts.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {counts.map(({ field, icon: Icon, label }) => (
            <li key={field} className="bg-muted inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold">
              <Icon className="text-muted-foreground size-4" aria-hidden /> {label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Status({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 text-xs leading-5 font-semibold ${active ? "border-[#9fd3a8] bg-[#eaf7ec] text-[#006c10]" : "bg-muted text-muted-foreground"}`}>
      <span className={`size-2 rounded-full ${active ? "bg-[#12a42a]" : "bg-muted-foreground/50"}`} aria-hidden />
      {active ? "Ativo" : "Desativado"}
    </span>
  );
}

async function Content() {
  const u = await requireAccess("property");
  const role = u.role as Role;
  const canEdit = can(role, "property", "write");
  const withPrice = can(role, "prices", "read");
  const db = getDb();
  const properties = listProperties(db, u, { includeInactive: canEdit });
  const adjustmentsByProperty = new Map<number, Adjustment[]>();
  const rulesByProperty = new Map<number, PriceRuleView[]>();
  const today = todayOf(new Date());
  const channels = reservationChannels(db);
  const listings = listingsByProperty(db, u);
  const covers = coversByProperty(db, u, properties.map((i) => i.id));
  if (withPrice) {
    for (const i of properties) {
      const r = listAdjustments(db, u, i.id);
      if (r.ok) adjustmentsByProperty.set(i.id, r.adjustments);
      const rules = listPriceRules(db, u, i.id);
      if (rules.ok) rulesByProperty.set(i.id, rules.rules);
    }
  }
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Imóveis e preços"
        trail={[{ label: "Imóveis e preços" }]}
        description={withPrice ? "Cadastro, ficha, preço-base, regras por dia da semana e ajustes por data de cada imóvel." : "Cadastro, horários e ficha de cada imóvel."}
        actions={[
          canEdit && {
            label: "Novo imóvel",
            icon: <Plus aria-hidden />,
            element: (
              <FormDrawer trigger={<><Plus aria-hidden /> Novo imóvel</>} title="Novo imóvel" description="Horários padrão e preço-base da noite.">
                <Form action={createPropertyAction} buttonLabel="Cadastrar">
                  <PropertyFields withPrice channels={channels} />
                </Form>
              </FormDrawer>
            ),
          },
        ]}
      />

      {properties.length === 0 ? (
        <p className="text-muted-foreground">
          {canEdit ? "Nenhum imóvel ainda. Use “Novo imóvel” para cadastrar o primeiro." : "Nenhum imóvel liberado para você ainda. Peça ao Dono."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {properties.map((i) => {
            const sheet = getSheet(db, u, i.id);
            return (
              <li key={i.id} className="bg-card flex flex-col gap-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-start gap-4">
                  {covers[i.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a foto exige sessão; o otimizador do Next não a alcança
                    <img src={`/api/fotos/${covers[i.id]}`} alt="" loading="lazy" className="aspect-video w-full rounded-md object-cover sm:w-44" />
                  ) : (
                    <span className="bg-muted text-muted-foreground grid aspect-video w-full place-items-center rounded-md sm:w-44">
                      <Home className="size-6" aria-hidden />
                    </span>
                  )}
                  <div className="flex min-w-60 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold">{i.name}</h2>
                      <Status active={i.active} />
                    </div>
                    <p className="text-muted-foreground text-sm">
                      Check-in {i.defaultCheckinTime} · check-out {i.defaultCheckoutTime}
                      {i.basePriceCents !== undefined ? ` · ${formatCurrency(i.basePriceCents)} a noite` : ""}
                    </p>
                    <Listings channels={channels} listings={listings[i.id]} />
                    {sheet.ok ? <Basics info={sheet.info} /> : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/imoveis/${i.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <ClipboardList aria-hidden /> Ficha
                  </Link>
                  {canEdit ? (
                    <>
                      <FormDrawer trigger={<><Pencil aria-hidden /> Editar</>} title={`Editar ${i.name}`} variant="outline" size="sm">
                        <Form action={updatePropertyAction.bind(null, i.id)} buttonLabel="Salvar alterações">
                          <PropertyFields i={i} withPrice={withPrice} channels={channels} listings={listings[i.id]} />
                        </Form>
                      </FormDrawer>
                      <form action={togglePropertyAction.bind(null, i.id, !i.active)} className="ml-auto">
                        <Button type="submit" variant={i.active ? "destructive" : "outline"} size="sm">
                          {i.active ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                          {i.active ? "Desativar" : "Reativar"}
                        </Button>
                      </form>
                    </>
                  ) : null}
                </div>
                {withPrice && i.basePriceCents !== undefined && can(role, "prices", "write") ? (
                  <PriceRules propertyId={i.id} basePriceCents={i.basePriceCents} today={today} rules={rulesByProperty.get(i.id) ?? []} />
                ) : null}
                {withPrice ? <Adjustments propertyId={i.id} canEdit={can(role, "prices", "write")} adjustments={adjustmentsByProperty.get(i.id) ?? []} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
