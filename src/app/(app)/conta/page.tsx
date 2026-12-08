import { Suspense } from "react";
import { changeEmailAction, changePasswordAction } from "@/app/access/actions";
import { Form } from "@/app/access/form";
import { PasswordFields } from "@/app/access/password-fields";
import { PageHeader } from "@/components/page-header";
import { Field, TextInput } from "@/components/ui/field";
import { can } from "@/lib/access/policies";
import { requireUser } from "@/lib/access/session";
import { SettingsTabs } from "../configuracoes/tabs";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Account() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const me = await requireUser();
  return (
    <div className="flex flex-col gap-8">
      {/* Quem administra chega aqui pelas abas das Configurações; os demais, pelo próprio nome no menu. */}
      {can(me.role, "settings", "read") ? <SettingsTabs current="/conta" /> : <PageHeader title="Minha conta" trail={[{ label: "Minha conta" }]} />}
      <div className="grid items-start gap-4 @2xl:grid-cols-2">
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="email">
          <h2 id="email" className="font-bold">
            E-mail
          </h2>
          <p className="text-muted-foreground text-sm">
            Hoje: <strong>{me.email}</strong>
          </p>
          <Form action={changeEmailAction} buttonLabel="Trocar e-mail">
            <Field label="Novo e-mail">
              <TextInput name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Senha atual">
              <TextInput name="current" type="password" autoComplete="current-password" required />
            </Field>
          </Form>
        </section>
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="password">
          <h2 id="password" className="font-bold">
            Senha
          </h2>
          <Form action={changePasswordAction} buttonLabel="Trocar senha">
            <PasswordFields />
          </Form>
        </section>
      </div>
    </div>
  );
}
