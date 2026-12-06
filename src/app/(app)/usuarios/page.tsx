import { Suspense } from "react";
import { KeyRound, UserCheck, UserX } from "lucide-react";
import { getDb } from "@/db/client";
import { Button } from "@/components/ui/button";
import { Campo, Entrada, Seletor } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoAlternarAtivo, acaoConvidar, acaoGerarLinkRecuperacao } from "@/app/acesso/actions";
import { acaoLiberarImoveis } from "@/app/calendario-acoes/actions";
import { imoveisDaEquipe, listarImoveis } from "@/lib/calendario/servico";
import { listarConvitesPendentes, listarUsuarios } from "@/lib/acesso/servico";
import { exigirPode } from "@/lib/acesso/sessao";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const ROTULO: Record<string, string> = { dono: "Dono", gestor: "Gestor", equipe: "Equipe" };

export default function Usuarios() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const eu = await exigirPode("usuarios");
  const db = getDb();
  const usuarios = listarUsuarios(db);
  const convites = listarConvitesPendentes(db);
  const imoveis = listarImoveis(db, eu);
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Usuários</h1>

      <section className="bg-card flex flex-col gap-4 rounded-lg border p-5" aria-labelledby="convidar">
        <h2 id="convidar" className="font-bold">
          Convidar alguém
        </h2>
        <Formulario action={acaoConvidar} rotuloBotao="Criar convite">
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Campo rotulo="E-mail">
              <Entrada name="email" type="email" required />
            </Campo>
            <Campo rotulo="Papel">
              <Seletor name="papel" defaultValue="equipe">
                <option value="gestor">Gestor</option>
                <option value="equipe">Equipe</option>
              </Seletor>
            </Campo>
          </div>
        </Formulario>
        {convites.length > 0 ? (
          <ul className="text-muted-foreground text-sm">
            {convites.map((c) => (
              <li key={c.id}>
                Convite pendente: {c.email} ({c.papel ? ROTULO[c.papel] : ""}), vale até {c.expiraEm.toLocaleDateString("pt-BR")}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="lista">
        <h2 id="lista" className="font-bold">
          Quem tem acesso
        </h2>
        <ul className="flex flex-col gap-3">
          {usuarios.map((u) => (
            <li key={u.id} className="bg-card flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {u.nome} {u.id === eu.id ? <span className="text-muted-foreground font-normal">(você)</span> : null}
                  </p>
                  <p className="text-muted-foreground truncate text-sm">
                    {u.email} · {ROTULO[u.papel]}
                    {u.ativo ? "" : " · desativado"}
                  </p>
                </div>
                {u.id !== eu.id ? (
                  <form action={acaoAlternarAtivo.bind(null, u.id, !u.ativo)}>
                    <Button type="submit" variant="outline" size="sm">
                      {u.ativo ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
                      {u.ativo ? "Desativar" : "Reativar"}
                    </Button>
                  </form>
                ) : null}
              </div>
              {u.papel === "equipe" ? (
                <Formulario action={acaoLiberarImoveis.bind(null, u.id)} rotuloBotao="Salvar imóveis liberados" variante="outline">
                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-semibold">Imóveis liberados</legend>
                    {imoveis.length === 0 ? (
                      <p className="text-muted-foreground text-sm">Cadastre um imóvel primeiro.</p>
                    ) : (
                      imoveis.map((i) => (
                        <label key={i.id} className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="imovel" value={i.id} defaultChecked={imoveisDaEquipe(db, u.id).includes(i.id)} className="size-4" />
                          {i.nome}
                        </label>
                      ))
                    )}
                  </fieldset>
                </Formulario>
              ) : null}
              {u.ativo ? (
                <Formulario action={acaoGerarLinkRecuperacao.bind(null, u.id)} rotuloBotao="Gerar link de nova senha" variante="outline">
                  <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                    <KeyRound className="size-3.5" aria-hidden /> Para quem esqueceu a senha, sem depender de e-mail.
                  </span>
                </Formulario>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
