import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requiredPasswordChangeAction, signOutAction } from "@/app/access/actions";
import { Form } from "@/app/access/form";
import { PasswordFields } from "@/app/access/password-fields";
import { sessionUser } from "@/lib/access/session";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function RequiredPasswordChange() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const me = await sessionUser();
  if (!me) redirect("/entrar");
  if (!me.mustChangePassword) redirect("/");
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Troque sua senha</h1>
        <p className="text-muted-foreground text-sm">O Dono pediu que você escolha uma nova senha antes de continuar.</p>
      </div>
      <Form action={requiredPasswordChangeAction} buttonLabel="Salvar nova senha">
        <PasswordFields />
      </Form>
      <form action={signOutAction}>
        <button type="submit" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
          Sair
        </button>
      </form>
    </>
  );
}
