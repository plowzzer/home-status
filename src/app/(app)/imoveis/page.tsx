import { Suspense } from "react";
import { Power, PowerOff } from "lucide-react";
import { getDb } from "@/db/client";
import { Button } from "@/components/ui/button";
import { Campo, Entrada } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoAlternarImovel, acaoAtualizarImovel, acaoCriarImovel } from "@/app/calendario-acoes/actions";
import { pode, type Papel } from "@/lib/acesso/politicas";
import { listarImoveis, type ImovelVisivel } from "@/lib/calendario/servico";
import { exigirPode } from "@/lib/acesso/sessao";
import { formatarReais } from "@/lib/dominio/dinheiro";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Imoveis() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}

function reaisParaCampo(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

function CamposImovel({ i, comPreco }: { i?: ImovelVisivel; comPreco: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Campo rotulo="Nome">
          <Entrada name="nome" defaultValue={i?.nome} required maxLength={120} />
        </Campo>
      </div>
      <Campo rotulo="Check-in padrão">
        <Entrada name="checkin" type="time" defaultValue={i?.checkinPadrao ?? "15:00"} required />
      </Campo>
      <Campo rotulo="Check-out padrão">
        <Entrada name="checkout" type="time" defaultValue={i?.checkoutPadrao ?? "11:00"} required />
      </Campo>
      {comPreco ? (
        <Campo rotulo="Preço-base da noite (R$)" dica="Vale quando nenhum ajuste de preço se aplica.">
          <Entrada name="preco" inputMode="decimal" defaultValue={i?.precoBaseCentavos ? reaisParaCampo(i.precoBaseCentavos) : ""} placeholder="350,00" required />
        </Campo>
      ) : null}
    </div>
  );
}

async function Conteudo() {
  const u = await exigirPode("imovel");
  const papel = u.papel as Papel;
  const podeEditar = pode(papel, "imovel", "escrever");
  const comPreco = pode(papel, "precos", "ler");
  const imoveis = listarImoveis(getDb(), u, { incluirInativos: podeEditar });
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Imóveis</h1>

      {podeEditar ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-5" aria-labelledby="novo">
          <h2 id="novo" className="font-bold">
            Cadastrar imóvel
          </h2>
          <Formulario action={acaoCriarImovel} rotuloBotao="Cadastrar">
            <CamposImovel comPreco />
          </Formulario>
        </section>
      ) : null}

      {imoveis.length === 0 ? (
        <p className="text-muted-foreground">
          {podeEditar ? "Nenhum imóvel ainda. Cadastre o primeiro acima." : "Nenhum imóvel liberado para você ainda. Peça ao Dono."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {imoveis.map((i) => (
            <li key={i.id} className="bg-card flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {i.nome}
                    {i.ativo ? "" : <span className="text-muted-foreground font-normal"> · desativado</span>}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Check-in {i.checkinPadrao} · check-out {i.checkoutPadrao}
                    {i.precoBaseCentavos !== undefined ? ` · ${formatarReais(i.precoBaseCentavos)} a noite` : ""}
                  </p>
                </div>
                {podeEditar ? (
                  <form action={acaoAlternarImovel.bind(null, i.id, !i.ativo)}>
                    <Button type="submit" variant="outline" size="sm">
                      {i.ativo ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                      {i.ativo ? "Desativar" : "Reativar"}
                    </Button>
                  </form>
                ) : null}
              </div>
              {podeEditar ? (
                <details className="group">
                  <summary className="text-primary cursor-pointer text-sm font-semibold">Editar</summary>
                  <div className="pt-4">
                    <Formulario action={acaoAtualizarImovel.bind(null, i.id)} rotuloBotao="Salvar alterações" variante="outline">
                      <CamposImovel i={i} comPreco={comPreco} />
                    </Formulario>
                  </div>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
