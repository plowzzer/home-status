import type { ComponentProps, ReactNode } from "react";
import { DateInput } from "@/components/date-input";
import { MaskedInput } from "@/components/masked-input";
import { Field, TextInput } from "@/components/ui/field";
import type { Customer } from "@/lib/customers/service";

const textarea = "border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4";

/** Campos do formulário de Cliente, usados no cadastro e na edição. Só o nome é obrigatório. */
export function CustomerFields({ customer }: { customer?: Customer }) {
  const input = (name: Exclude<keyof Customer, "id" | "doNotAcceptAgain">, label: string, props: ComponentProps<"input"> = {}) => (
    <Field label={label}>
      <TextInput name={name} defaultValue={customer?.[name]} {...props} />
    </Field>
  );
  return (
    <div className="flex flex-col gap-6">
      <Group title="Contato">
        <div className="sm:col-span-2">{input("name", "Nome", { required: true, maxLength: 120 })}</div>
        <Field label="Telefone">
          <MaskedInput mask="phone" name="phone" type="tel" defaultValue={customer?.phone} maxLength={200} />
        </Field>
        {input("email", "E-mail", { inputMode: "email", maxLength: 200 })}
        <div className="sm:col-span-2">{input("address", "Endereço", { maxLength: 300, placeholder: "Rua, número, bairro, CEP" })}</div>
        {input("city", "Cidade", { maxLength: 80 })}
      </Group>
      <Group title="Documentos e contrato">
        <Field label="Documento">
          <MaskedInput mask="document" name="document" defaultValue={customer?.document} maxLength={40} placeholder="CPF ou passaporte" />
        </Field>
        {input("idCard", "RG", { maxLength: 40 })}
        <Field label="Nascimento">
          <DateInput name="birthDate" defaultValue={customer?.birthDate} />
        </Field>
        {input("nationality", "Nacionalidade", { maxLength: 60 })}
        {input("maritalStatus", "Estado civil", { maxLength: 40 })}
        {input("occupation", "Profissão", { maxLength: 80 })}
      </Group>
      <Group title="Relacionamento">
        {input("howFound", "Como conheceu vocês", { maxLength: 120 })}
        {input("pet", "Pet", { maxLength: 200, placeholder: "Ex.: cachorro pequeno" })}
        <div className="sm:col-span-2">
          <Field label="Preferências">
            <textarea name="preferences" defaultValue={customer?.preferences} maxLength={1000} rows={2} className={textarea} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Observação">
            <textarea name="remarks" defaultValue={customer?.remarks} maxLength={1000} rows={3} className={textarea} />
          </Field>
        </div>
      </Group>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="do_not_accept" defaultChecked={customer?.doNotAcceptAgain} className="size-4" />
        Não aceitar de novo
      </label>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="mb-3 font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}
