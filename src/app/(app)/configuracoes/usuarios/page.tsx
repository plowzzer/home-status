import { Suspense } from "react";
import { KeyRound, Building, RotateCcwKey, UserCheck, UserPlus, UserX } from "lucide-react";
import { getDb } from "@/db/client";
import { Button } from "@/components/ui/button";
import { Field, TextInput, SelectInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { FormDrawer } from "@/components/form-drawer";
import { toggleActiveAction, inviteAction, generateRecoveryLinkAction, requirePasswordChangeAction } from "@/app/access/actions";
import { grantPropertiesAction } from "@/app/calendar-actions/actions";
import { staffProperties, listProperties } from "@/lib/calendar/service";
import { listPendingInvitations, listUsers } from "@/lib/access/service";
import { requireAccess } from "@/lib/access/session";
import { SettingsTabs } from "../tabs";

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
    <div className="flex flex-col gap-8">
      <SettingsTabs
        current="/configuracoes/usuarios"
        actions={[
          {
            label: "Convidar alguém",
            icon: <UserPlus aria-hidden />,
            element: (
              <FormDrawer trigger={<><UserPlus aria-hidden /> Convidar alguém</>} title="Convidar alguém" description="A pessoa cria a própria senha pelo link do convite.">
                <Form action={inviteAction} buttonLabel="Criar convite">
                  <Field label="E-mail">
                    <TextInput name="email" type="email" required />
                  </Field>
                  <Field label="Papel">
                    <SelectInput name="role" defaultValue="staff">
                      <option value="manager">Gestor</option>
                      <option value="staff">Equipe</option>
                    </SelectInput>
                  </Field>
                </Form>
              </FormDrawer>
            ),
          },
        ]}
      />
      {invitations.length > 0 ? (
        <ul className="text-muted-foreground text-sm">
          {invitations.map((c) => (
            <li key={c.id}>
              Convite pendente: {c.email} ({c.role ? LABELS[c.role] : ""}), vale até {c.expiresAt.toLocaleDateString("pt-BR")}
            </li>
          ))}
        </ul>
      ) : null}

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
                    {u.mustChangePassword ? " · troca de senha pedida" : ""}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {u.role === "staff" ? (
                  <FormDrawer trigger={<><Building aria-hidden /> Imóveis liberados</>} title={`Imóveis de ${u.name}`} description="A Equipe só vê o que estiver marcado." variant="outline" size="sm">
                    <Form action={grantPropertiesAction.bind(null, u.id)} buttonLabel="Salvar imóveis liberados">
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
                  </FormDrawer>
                ) : null}
                {u.active ? (
                  <FormDrawer trigger={<><KeyRound aria-hidden /> Link de nova senha</>} title={`Nova senha de ${u.name}`} variant="outline" size="sm">
                    <Form action={generateRecoveryLinkAction.bind(null, u.id)} buttonLabel="Gerar link de nova senha">
                      <p className="text-muted-foreground text-sm">Para quem esqueceu a senha, sem depender de e-mail. O link vale por 1 hora.</p>
                    </Form>
                  </FormDrawer>
                ) : null}
                {u.id !== me.id && u.active ? (
                  <form action={requirePasswordChangeAction.bind(null, u.id, !u.mustChangePassword)}>
                    <Button type="submit" variant="outline" size="sm">
                      <RotateCcwKey aria-hidden />
                      {u.mustChangePassword ? "Cancelar pedido de troca" : "Pedir troca de senha"}
                    </Button>
                  </form>
                ) : null}
                {u.id !== me.id ? (
                  <form action={toggleActiveAction.bind(null, u.id, !u.active)}>
                    <Button type="submit" variant="outline" size="sm">
                      {u.active ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
                      {u.active ? "Desativar" : "Reativar"}
                    </Button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
