import { Suspense } from "react";
import { KeyRound, UserCheck, UserX } from "lucide-react";
import { getDb } from "@/db/client";
import { Button } from "@/components/ui/button";
import { Field, TextInput, SelectInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { toggleActiveAction, inviteAction, generateRecoveryLinkAction } from "@/app/access/actions";
import { grantPropertiesAction } from "@/app/calendar-actions/actions";
import { staffProperties, listProperties } from "@/lib/calendar/service";
import { listPendingInvitations, listUsers } from "@/lib/access/service";
import { requireAccess } from "@/lib/access/session";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const LABELS: Record<string, string> = { owner: "Dono", manager: "Gestor", staff: "Equipe" };

export default function Users() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const me = await requireAccess("users");
  const db = getDb();
  const users = listUsers(db);
  const invitations = listPendingInvitations(db);
  const properties = listProperties(db, me);
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Usuários</h1>

      <section className="bg-card flex flex-col gap-4 rounded-lg border p-5" aria-labelledby="invite">
        <h2 id="invite" className="font-bold">
          Convidar alguém
        </h2>
        <Form action={inviteAction} buttonLabel="Criar convite">
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Field label="E-mail">
              <TextInput name="email" type="email" required />
            </Field>
            <Field label="Papel">
              <SelectInput name="role" defaultValue="staff">
                <option value="manager">Gestor</option>
                <option value="staff">Equipe</option>
              </SelectInput>
            </Field>
          </div>
        </Form>
        {invitations.length > 0 ? (
          <ul className="text-muted-foreground text-sm">
            {invitations.map((c) => (
              <li key={c.id}>
                Convite pendente: {c.email} ({c.role ? LABELS[c.role] : ""}), vale até {c.expiresAt.toLocaleDateString("pt-BR")}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="list">
        <h2 id="list" className="font-bold">
          Quem tem acesso
        </h2>
        <ul className="flex flex-col gap-3">
          {users.map((u) => (
            <li key={u.id} className="bg-card flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {u.name} {u.id === me.id ? <span className="text-muted-foreground font-normal">(você)</span> : null}
                  </p>
                  <p className="text-muted-foreground truncate text-sm">
                    {u.email} · {LABELS[u.role]}
                    {u.active ? "" : " · desativado"}
                  </p>
                </div>
                {u.id !== me.id ? (
                  <form action={toggleActiveAction.bind(null, u.id, !u.active)}>
                    <Button type="submit" variant="outline" size="sm">
                      {u.active ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
                      {u.active ? "Desativar" : "Reativar"}
                    </Button>
                  </form>
                ) : null}
              </div>
              {u.role === "staff" ? (
                <Form action={grantPropertiesAction.bind(null, u.id)} buttonLabel="Salvar imóveis liberados" variant="outline">
                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-semibold">Imóveis liberados</legend>
                    {properties.length === 0 ? (
                      <p className="text-muted-foreground text-sm">Cadastre um imóvel primeiro.</p>
                    ) : (
                      properties.map((i) => (
                        <label key={i.id} className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="property" value={i.id} defaultChecked={staffProperties(db, u.id).includes(i.id)} className="size-4" />
                          {i.name}
                        </label>
                      ))
                    )}
                  </fieldset>
                </Form>
              ) : null}
              {u.active ? (
                <Form action={generateRecoveryLinkAction.bind(null, u.id)} buttonLabel="Gerar link de nova senha" variant="outline">
                  <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                    <KeyRound className="size-3.5" aria-hidden /> Para quem esqueceu a senha, sem depender de e-mail.
                  </span>
                </Form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
