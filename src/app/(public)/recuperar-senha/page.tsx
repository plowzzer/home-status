import Link from "next/link";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { requestRecoveryAction } from "@/app/access/actions";

export default function RecoverPage() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Recuperar senha</h1>
        <p className="text-muted-foreground text-sm">Informe seu e-mail para receber um link de redefinição.</p>
      </div>
      <Form action={requestRecoveryAction} buttonLabel="Enviar link">
        <Field label="E-mail">
          <TextInput name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
      </Form>
      <Link href="/entrar" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
        Voltar ao login
      </Link>
    </>
  );
}
