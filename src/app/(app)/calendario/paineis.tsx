import { CalendarX, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, Entrada, Seletor } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import {
  acaoCancelarReserva,
  acaoCriarAjuste,
  acaoCriarBloqueio,
  acaoCriarReserva,
  acaoRemoverAjuste,
  acaoRemoverBloqueio,
} from "@/app/calendario-acoes/actions";
import { formatarReais } from "@/lib/dominio/dinheiro";
import { somarDias, type Data } from "@/lib/dominio/datas";
import type { Ajuste } from "@/lib/dominio/precos";
import type { BloqueioDoMes, ImovelVisivel, ReservaDoMes } from "@/lib/calendario/servico";

export type Papeis = { reservar: boolean; bloquear: boolean; ajustar: boolean; verValores: boolean };

function SeletorImovel({ imoveis, atual }: { imoveis: ImovelVisivel[]; atual: number }) {
  return (
    <Campo rotulo="Imóvel">
      <Seletor name="imovel" defaultValue={atual}>
        {imoveis.map((i) => (
          <option key={i.id} value={i.id}>
            {i.nome}
          </option>
        ))}
      </Seletor>
    </Campo>
  );
}

const dataBr = (d: Data) => d.split("-").reverse().join("/");

export function Paineis({
  imoveis,
  imovelAtual,
  canais,
  dia,
  papeis,
}: {
  imoveis: ImovelVisivel[];
  imovelAtual: number;
  canais: { id: number; nome: string }[];
  dia?: Data;
  papeis: Papeis;
}) {
  const chave = `${imovelAtual}-${dia ?? ""}`;
  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))]">
      {papeis.reservar ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="p-reserva">
          <h2 id="p-reserva" className="font-bold">
            Nova reserva
          </h2>
          <Formulario key={`r${chave}`} action={acaoCriarReserva} rotuloBotao="Lançar reserva">
            <SeletorImovel imoveis={imoveis} atual={imovelAtual} />
            <Campo rotulo="Canal">
              <Seletor name="canal">
                {canais.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Seletor>
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Entrada">
                <Entrada name="entrada" type="date" defaultValue={dia} required />
              </Campo>
              <Campo rotulo="Saída">
                <Entrada name="saida" type="date" defaultValue={dia ? somarDias(dia, 1) : undefined} required />
              </Campo>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Hóspedes">
                <Entrada name="hospedes" type="number" min={1} max={99} defaultValue={2} required />
              </Campo>
              {papeis.verValores ? (
                <Campo rotulo="Valor bruto (R$)" dica="Em branco: usa o preço do calendário.">
                  <Entrada name="valor" inputMode="decimal" placeholder="sugerido" />
                </Campo>
              ) : null}
            </div>
          </Formulario>
        </section>
      ) : null}

      {papeis.bloquear ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="p-bloqueio">
          <h2 id="p-bloqueio" className="font-bold">
            Bloquear período
          </h2>
          <Formulario key={`b${chave}`} action={acaoCriarBloqueio} rotuloBotao="Bloquear" variante="outline">
            <SeletorImovel imoveis={imoveis} atual={imovelAtual} />
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Primeira noite">
                <Entrada name="primeira" type="date" defaultValue={dia} required />
              </Campo>
              <Campo rotulo="Última noite">
                <Entrada name="ultima" type="date" defaultValue={dia} required />
              </Campo>
            </div>
            <Campo rotulo="Motivo (opcional)">
              <Entrada name="motivo" maxLength={200} placeholder="Obra, uso da família…" />
            </Campo>
          </Formulario>
        </section>
      ) : null}

      {papeis.ajustar ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="p-ajuste">
          <h2 id="p-ajuste" className="font-bold">
            Ajuste de preço
          </h2>
          <Formulario key={`a${chave}`} action={acaoCriarAjuste} rotuloBotao="Salvar ajuste" variante="outline">
            <SeletorImovel imoveis={imoveis} atual={imovelAtual} />
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Primeira noite">
                <Entrada name="primeira" type="date" defaultValue={dia} required />
              </Campo>
              <Campo rotulo="Última noite">
                <Entrada name="ultima" type="date" defaultValue={dia} required />
              </Campo>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Preço da noite (R$)">
                <Entrada name="preco" inputMode="decimal" placeholder="450,00" required />
              </Campo>
              <Campo rotulo="Estadia mínima">
                <Entrada name="minimo" type="number" min={1} placeholder="opcional" />
              </Campo>
            </div>
          </Formulario>
        </section>
      ) : null}
    </div>
  );
}

export function ListasDoMes({
  reservas,
  bloqueios,
  ajustes,
  papeis,
}: {
  reservas: ReservaDoMes[];
  bloqueios: BloqueioDoMes[];
  ajustes?: Ajuste[];
  papeis: Papeis;
}) {
  const vazio = reservas.length === 0 && bloqueios.length === 0 && (ajustes?.length ?? 0) === 0;
  if (vazio) return <p className="text-muted-foreground text-sm">Nada lançado neste mês para este imóvel.</p>;
  return (
    <div className="flex flex-col gap-6">
      {reservas.length > 0 ? (
        <section aria-labelledby="l-reservas" className="flex flex-col gap-2">
          <h2 id="l-reservas" className="font-bold">
            Reservas do mês
          </h2>
          <ul className="flex flex-col gap-2">
            {reservas.map((r) => (
              <li key={r.id} className={`bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm ${r.cancelada ? "opacity-60" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${r.cancelada ? "line-through" : ""}`}>
                    {dataBr(r.entrada)} → {dataBr(r.saida)}
                  </p>
                  <p className="text-muted-foreground">
                    {r.canal} · {r.hospedes} {r.hospedes === 1 ? "hóspede" : "hóspedes"}
                    {r.valorBrutoCentavos !== undefined ? ` · ${formatarReais(r.valorBrutoCentavos)}` : ""}
                    {r.cancelada ? " · cancelada" : ""}
                  </p>
                </div>
                {papeis.reservar && !r.cancelada ? (
                  <form action={acaoCancelarReserva.bind(null, r.id)}>
                    <Button type="submit" variant="outline" size="sm">
                      <CalendarX aria-hidden /> Cancelar
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {bloqueios.length > 0 ? (
        <section aria-labelledby="l-bloqueios" className="flex flex-col gap-2">
          <h2 id="l-bloqueios" className="font-bold">
            Bloqueios
          </h2>
          <ul className="flex flex-col gap-2">
            {bloqueios.map((b) => (
              <li key={b.id} className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {dataBr(b.entrada)} → {dataBr(b.saida)}
                  </p>
                  <p className="text-muted-foreground">{b.motivo || "Sem motivo"}</p>
                </div>
                {papeis.bloquear ? (
                  <form action={acaoRemoverBloqueio.bind(null, b.id)}>
                    <Button type="submit" variant="outline" size="sm">
                      <Trash2 aria-hidden /> Remover
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {ajustes && ajustes.length > 0 ? (
        <section aria-labelledby="l-ajustes" className="flex flex-col gap-2">
          <h2 id="l-ajustes" className="font-bold">
            Ajustes de preço
          </h2>
          <ul className="flex flex-col gap-2">
            {ajustes.map((a) => (
              <li key={a.id} className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {dataBr(a.inicio)} → {dataBr(a.fim)}
                  </p>
                  <p className="text-muted-foreground">
                    {formatarReais(a.precoCentavos)} a noite{a.estadiaMinima ? ` · mínimo ${a.estadiaMinima} noites` : ""}
                  </p>
                </div>
                {papeis.ajustar ? (
                  <form action={acaoRemoverAjuste.bind(null, a.id)}>
                    <Button type="submit" variant="outline" size="sm">
                      <Trash2 aria-hidden /> Remover
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
