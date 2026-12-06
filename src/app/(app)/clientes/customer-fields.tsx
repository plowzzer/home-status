import { Field, TextInput } from "@/components/ui/field";
import type { Customer } from "@/lib/customers/service";

/** Campos do formulário de Cliente, usados no cadastro e na edição. */
export function CustomerFields({ customer }: { customer?: Customer }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Nome">
          <TextInput name="name" defaultValue={customer?.name} required maxLength={120} />
        </Field>
      </div>
      <Field label="Contato">
        <TextInput name="contact" defaultValue={customer?.contact} maxLength={200} placeholder="Telefone ou e-mail" />
      </Field>
      <Field label="Documento">
        <TextInput name="document" defaultValue={customer?.document} maxLength={40} placeholder="CPF ou passaporte" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Observação">
          <textarea
            name="remarks"
            defaultValue={customer?.remarks}
            maxLength={1000}
            rows={3}
            className="border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4"
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
        <input type="checkbox" name="do_not_accept" defaultChecked={customer?.doNotAcceptAgain} className="size-4" />
        Não aceitar de novo
      </label>
    </div>
  );
}
