import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { CopyButton } from "@/app/access/copy-button";
import { FormDrawer } from "@/components/form-drawer";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/ui/button";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import { addAmenityAction, removeAmenityAction, saveAmenitiesAction, updateSheetAction } from "@/app/property-actions/actions";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { AMENITY_CATEGORIES, AMENITY_STATUSES, AMENITY_STATUS_LABEL } from "@/lib/domain/amenities";
import {
  ACCESS_FIELDS,
  COUNT_FIELDS,
  DESCRIPTION_FIELDS,
  fieldLabel,
  formatCount,
  isInformed,
  MAX_COUNT,
  MAX_LONG_TEXT,
  MAX_SHORT_TEXT,
  PROPERTY_TYPES,
  sheetText,
  type Amenity,
  type SheetInfo,
} from "@/lib/domain/property-sheet";
import { listChannels, listingsByProperty } from "@/lib/calendar/service";
import { listPhotos } from "@/lib/photos/service";
import { Listings } from "@/components/listings";
import { getSheet } from "@/lib/property-sheet/service";
import { Gallery } from "./gallery";
import { PhotoUpload } from "./photos";
import { PageHeader } from "@/components/page-header";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function SheetPage({ params }: PageProps<"/imoveis/[id]">) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

const textareaClass = "border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4";

const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

function Section({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="bg-card flex flex-col gap-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="flex-1 font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Painel que edita um grupo de campos da ficha. */
function Edit({ propertyId, title, description, children }: { propertyId: number; title: string; description?: string; children: ReactNode }) {
  return (
    <FormDrawer trigger={<><Pencil aria-hidden /> Editar</>} title={title} description={description} variant="outline" size="sm">
      <Form action={updateSheetAction.bind(null, propertyId)} buttonLabel="Salvar">
        {children}
      </Form>
    </FormDrawer>
  );
}

function Details({ info, fields }: { info: SheetInfo; fields: (keyof SheetInfo)[] }) {
  const filled = fields.filter((f) => info[f] !== null && info[f] !== "");
  if (filled.length === 0) return <p className="text-muted-foreground text-sm">Nada preenchido.</p>;
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[12rem_1fr]">
      {filled.map((f) => {
        const value = info[f];
        return (
          <div key={f} className="contents">
            <dt className="text-muted-foreground">{fieldLabel(f)}</dt>
            <dd className="min-w-0 break-words whitespace-pre-wrap">{typeof value === "number" ? formatCount(value) : value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

const amenityRef = (a: Amenity) => a.key ?? `#${a.id}`;

function AmenityForm({ propertyId, amenities }: { propertyId: number; amenities: Amenity[] }) {
  return (
    <Form action={saveAmenitiesAction.bind(null, propertyId)} buttonLabel="Salvar comodidades">
      {AMENITY_CATEGORIES.map((c) => {
        const items = amenities.filter((a) => a.category === c.key);
        const marked = items.filter((a) => a.status !== "unknown").length;
        return (
          <details key={c.key} className="rounded-md border">
            <summary className="cursor-pointer p-3 text-sm font-semibold">
              {c.label}{" "}
              <span className="text-muted-foreground font-normal">
                {marked} de {items.length}
              </span>
            </summary>
            <div className="flex flex-col gap-4 border-t p-3">
              {items.map((a) => (
                <fieldset key={amenityRef(a)} className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-sm font-semibold">{a.name}</legend>
                  <div className="flex flex-wrap gap-4 text-sm">
                    {AMENITY_STATUSES.map((s) => (
                      <label key={s} className="flex min-h-6 items-center gap-1.5">
                        <input type="radio" name={`status:${amenityRef(a)}`} value={s} defaultChecked={a.status === s} className="size-4" />
                        {AMENITY_STATUS_LABEL[s]}
                      </label>
                    ))}
                  </div>
                  <TextInput name={`note:${amenityRef(a)}`} defaultValue={a.note} maxLength={200} placeholder="Observação" aria-label={`Observação de ${a.name}`} className="h-9" />
                </fieldset>
              ))}
            </div>
          </details>
        );
      })}
    </Form>
  );
}

function AmenityList({ amenities, canEdit }: { amenities: Amenity[]; canEdit: boolean }) {
  // Item acrescentado aparece mesmo sem marcação, para poder ser removido.
  const shown = amenities.filter(isInformed);
  if (shown.length === 0) return <p className="text-muted-foreground text-sm">Nenhuma comodidade marcada ainda.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {AMENITY_CATEGORIES.map((c) => {
        const items = shown.filter((a) => a.category === c.key);
        if (items.length === 0) return null;
        return (
          <div key={c.key} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">{c.label}</h3>
            <ul className="flex flex-col gap-0.5 text-sm">
              {items.map((a) => (
                <li key={amenityRef(a)} className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 break-words">
                    <span className={a.status === "no" ? "text-muted-foreground line-through" : ""}>{a.name}</span>
                    {a.status !== "yes" ? <span className="text-muted-foreground"> · {AMENITY_STATUS_LABEL[a.status].toLocaleLowerCase("pt-BR")}</span> : null}
                    {a.note ? <span className="text-muted-foreground">: {a.note}</span> : null}
                  </span>
                  {canEdit && a.key === null ? (
                    <form action={removeAmenityAction.bind(null, a.id as number)}>
                      <Button type="submit" variant="ghost" size="icon-xs" aria-label={`Remover ${a.name}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/imoveis/[id]">, "params">) {
  const u = await requireAccess("property");
  const canEdit = can(u.role as Role, "property", "write");
  const db = getDb();
  const id = Number((await params).id);
  const result = getSheet(db, u, id);
  if (!result.ok) notFound();
  const { property, info, amenities } = result;
  const photos = listPhotos(db, u, id);
  const text = sheetText({
    propertyName: property.name,
    checkinTime: property.defaultCheckinTime,
    checkoutTime: property.defaultCheckoutTime,
    info,
    amenities,
    photoCaptions: photos.map((p) => p.caption),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageHeader
          title={
            <>
              Ficha: {property.name}
              {property.active ? "" : <span className="text-muted-foreground font-normal"> · desativado</span>}
            </>
          }
          trail={[{ label: "Imóveis e preços", href: "/imoveis" }, { label: property.name }]}
          description={
            <p className="text-sm">
              Copie a ficha e cole numa IA junto da pergunta. O texto <b>inclui senhas e códigos</b>; preços e reservas ficam de fora.
            </p>
          }
          actions={[{ label: "Copiar ficha", icon: null, element: <CopyButton text={text} label="Copiar ficha" size="pill" /> }]}
        />
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Ver o texto copiado</summary>
          <pre className="bg-muted mt-2 max-h-96 overflow-auto rounded-md p-3 text-xs whitespace-pre-wrap">{text}</pre>
        </details>
      </div>

      <Section id="fotos" title="Fotos">
        {photos.length === 0 ? <p className="text-muted-foreground text-sm">Nenhuma foto.</p> : <Gallery photos={photos} canEdit={canEdit} />}
        {canEdit ? <PhotoUpload propertyId={id} /> : null}
      </Section>

      <Section
        id="basico"
        title="Básico"
        action={
          canEdit ? (
            <Edit propertyId={id} title="Editar o básico" description="Os horários de check-in e check-out são editados em Imóveis e preços.">
              <Field label={fieldLabel("propertyType")}>
                <TextInput name="propertyType" list="property-types" defaultValue={info.propertyType} maxLength={MAX_SHORT_TEXT} />
                <datalist id="property-types">
                  {PROPERTY_TYPES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </Field>
              <Field label={fieldLabel("address")}>
                <TextInput name="address" defaultValue={info.address} maxLength={MAX_SHORT_TEXT} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                {keys(COUNT_FIELDS).map((f) => (
                  <NumberField key={f} name={f} label={COUNT_FIELDS[f]} defaultValue={info[f]} min={0} max={MAX_COUNT} step={f === "bathrooms" ? 0.5 : 1} />
                ))}
              </div>
              <Field label={fieldLabel("bedsDetail")} hint="Ex.: suíte com cama de casal; quarto 2 com um beliche; sofá-cama na sala.">
                <textarea name="bedsDetail" defaultValue={info.bedsDetail} maxLength={MAX_LONG_TEXT} rows={4} className={textareaClass} />
              </Field>
            </Edit>
          ) : null
        }
      >
        <Details info={info} fields={["propertyType", "address", ...keys(COUNT_FIELDS), "bedsDetail"]} />
        <p className="text-muted-foreground text-sm">
          Check-in {property.defaultCheckinTime} · check-out {property.defaultCheckoutTime}
        </p>
        <Listings channels={listChannels(db)} listings={listingsByProperty(db, u)[id]} />
      </Section>

      <Section
        id="comodidades"
        title="Comodidades"
        action={
          canEdit ? (
            <>
              <FormDrawer trigger={<><Plus aria-hidden /> Acrescentar</>} title="Acrescentar comodidade" description="Para o que não está na lista pronta." variant="outline" size="sm">
                <Form action={addAmenityAction.bind(null, id)} buttonLabel="Acrescentar">
                  <Field label="Nome">
                    <TextInput name="name" required maxLength={60} placeholder="Caiaque" />
                  </Field>
                  <Field label="Categoria">
                    <SelectInput name="category" required defaultValue="outdoor">
                      {AMENITY_CATEGORIES.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <Field label="Observação" hint="Opcional.">
                    <TextInput name="note" maxLength={200} />
                  </Field>
                </Form>
              </FormDrawer>
              <FormDrawer trigger={<><ListChecks aria-hidden /> Marcar</>} title="Comodidades" description="Marque o que o imóvel tem e o que não tem. O que ficar como não informado não entra na ficha." variant="outline" size="sm">
                <AmenityForm propertyId={id} amenities={amenities} />
              </FormDrawer>
            </>
          ) : null
        }
      >
        <AmenityList amenities={amenities} canEdit={canEdit} />
      </Section>

      <Section
        id="textos"
        title="Descrição e orientações"
        action={
          canEdit ? (
            <Edit propertyId={id} title="Editar descrição e orientações">
              {keys(DESCRIPTION_FIELDS).map((f) => (
                <Field key={f} label={DESCRIPTION_FIELDS[f]}>
                  <textarea name={f} defaultValue={info[f]} maxLength={MAX_LONG_TEXT} rows={4} className={textareaClass} />
                </Field>
              ))}
            </Edit>
          ) : null
        }
      >
        <Details info={info} fields={keys(DESCRIPTION_FIELDS)} />
      </Section>

      <Section
        id="acessos"
        title="Acessos"
        action={
          canEdit ? (
            <Edit propertyId={id} title="Editar acessos" description="Quem vê este imóvel (inclusive a Equipe liberada) vê estes dados.">
              {keys(ACCESS_FIELDS).map((f) => (
                <Field key={f} label={ACCESS_FIELDS[f]}>
                  <TextInput name={f} defaultValue={info[f]} maxLength={MAX_SHORT_TEXT} autoComplete="off" />
                </Field>
              ))}
            </Edit>
          ) : null
        }
      >
        <Details info={info} fields={keys(ACCESS_FIELDS)} />
      </Section>
    </div>
  );
}
