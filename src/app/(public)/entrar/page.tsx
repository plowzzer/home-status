import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { signInAction } from "@/app/access/actions";
import { userExists } from "@/lib/access/service";
import { currentUser } from "@/lib/access/session";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/entrar">, "searchParams">) {
  if (await currentUser()) redirect("/");
  if (!userExists(getDb())) redirect("/primeiro-acesso");
  const { reset } = await searchParams;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Entrar</h1>
        {reset ? <p className="text-sm font-semibold text-[#006c10]">Senha alterada. Entre com a nova senha.</p> : null}
      </div>
      <Form action={signInAction} buttonLabel="Entrar">
        <Field label="E-mail">
          <TextInput name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Senha">
          <TextInput name="password" type="password" autoComplete="current-password" required />
        </Field>
      </Form>
      <Link href="/recuperar-senha" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
        Esqueci minha senha
      </Link>
    </>
  );
}
