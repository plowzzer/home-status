import { Suspense } from "react";
import Link from "next/link";
import { Plus, TriangleAlert } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { createCustomerAction } from "@/app/reservation-actions/actions";
import { Field, TextInput } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { FormDrawer } from "@/components/form-drawer";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listCustomers } from "@/lib/customers/service";
import { CustomerFields } from "./customer-fields";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Customers({ searchParams }: PageProps<"/clientes">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/clientes">, "searchParams">) {
  const u = await requireAccess("customer");
  const role = u.role as Role;
  const sp = await searchParams;
  const search = typeof sp.q === "string" ? sp.q : "";
  const result = listCustomers(getDb(), u, search);
  const customers = result.ok ? result.customers : [];
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-extrabold tracking-tight">Clientes</h1>
        {can(role, "customer", "write") ? (
          <FormDrawer trigger={<><Plus aria-hidden /> Novo cliente</>} title="Novo cliente" description="Só o nome é obrigatório.">
            <Form action={createCustomerAction} buttonLabel="Cadastrar cliente">
              <CustomerFields />
            </Form>
          </FormDrawer>
        ) : null}
      </div>

      <form role="search" className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Buscar por nome">
            <TextInput type="search" name="q" defaultValue={search} placeholder="Parte do nome, sem acento" />
          </Field>
        </div>
        <Button type="submit" variant="outline" className="h-11">
          Buscar
        </Button>
      </form>

      {customers.length === 0 ? (
        <p className="text-muted-foreground text-sm">{search ? "Nenhum cliente com esse nome." : "Nenhum cliente cadastrado ainda."}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {customers.map((c) => (
            <li key={c.id} className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  <Link href={`/clientes/${c.id}`} className="text-primary underline-offset-4 hover:underline">
                    {c.name}
                  </Link>
                </p>
                <p className="text-muted-foreground">
                  {c.contact || "Sem contato"} · {c.reservations} {c.reservations === 1 ? "reserva" : "reservas"}
                </p>
              </div>
              {c.doNotAcceptAgain ? (
                <span className="text-destructive flex items-center gap-1 text-xs font-semibold">
                  <TriangleAlert className="size-3.5" aria-hidden /> não aceitar de novo
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
