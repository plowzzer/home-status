import Link from "next/link";
import { diaDaSemana, type Data } from "@/lib/dominio/datas";
import { formatarReaisCurto } from "@/lib/dominio/dinheiro";
import type { DiaDoCalendario } from "@/lib/dominio/calendario";
import type { BloqueioDoMes, ReservaDoMes } from "@/lib/calendario/servico";

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function GradeMes({
  dias,
  reservas,
  bloqueios,
  hoje,
  selecionado,
  hrefDoDia,
}: {
  dias: DiaDoCalendario[];
  reservas: ReservaDoMes[];
  bloqueios: BloqueioDoMes[];
  hoje: Data;
  selecionado?: Data;
  hrefDoDia: (d: Data) => string;
}) {
  const reservaPorId = new Map(reservas.map((r) => [r.id, r]));
  const bloqueioPorId = new Map(bloqueios.map((b) => [b.id, b]));
  const vazios = diaDaSemana(dias[0].data);
  const jaMostrados = new Set<string>();

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="text-muted-foreground grid grid-cols-7 border-b text-center text-xs font-semibold">
        {SEMANA.map((s) => (
          <div key={s} className="py-2">
            {s}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: vazios }, (_, i) => (
          <div key={`v${i}`} className="bg-muted/40 min-h-20 border-r border-b" />
        ))}
        {dias.map((d) => {
          const dia = Number(d.data.slice(8));
          const reserva = d.noite?.tipo === "reserva" ? reservaPorId.get(d.noite.id) : undefined;
          const bloqueio = d.noite?.tipo === "bloqueio" ? bloqueioPorId.get(d.noite.id) : undefined;
          // O rótulo aparece uma vez por reserva/bloqueio no mês (no primeiro dia visível ou no começo da semana).
          const chave = d.noite ? `${d.noite.tipo}${d.noite.id}` : "";
          const mostrarRotulo = d.noite && (!jaMostrados.has(chave) || diaDaSemana(d.data) === 0);
          if (d.noite) jaMostrados.add(chave);
          return (
            <Link
              key={d.data}
              href={hrefDoDia(d.data)}
              aria-label={`${dia}${d.noite ? (reserva ? ", reservado" : ", bloqueado") : ", livre"}`}
              className={[
                "relative flex min-h-20 flex-col gap-1 border-r border-b p-1.5 text-xs transition-colors hover:bg-secondary",
                reserva ? "bg-primary/10" : bloqueio ? "bg-muted" : "",
                d.data === selecionado ? "ring-primary ring-2 ring-inset" : "",
              ].join(" ")}
            >
              <span className="flex items-center justify-between">
                <span className={d.data === hoje ? "bg-primary text-primary-foreground grid size-5 place-items-center rounded-full font-bold" : "font-semibold"}>
                  {dia}
                </span>
                {d.saidas.length > 0 ? <span className="text-muted-foreground text-[10px]">saída</span> : null}
              </span>
              {d.precoCentavos !== undefined ? (
                <span className={d.comAjuste ? "text-primary font-semibold" : "text-muted-foreground"}>
                  {formatarReaisCurto(d.precoCentavos)}
                  {d.estadiaMinima ? <span className="font-normal"> · mín {d.estadiaMinima}</span> : null}
                </span>
              ) : null}
              {mostrarRotulo && reserva ? (
                <span className="bg-primary text-primary-foreground truncate rounded px-1.5 py-0.5 font-semibold">
                  {reserva.canal} · {reserva.hospedes}p
                </span>
              ) : null}
              {mostrarRotulo && bloqueio ? (
                <span className="bg-foreground/80 text-background truncate rounded px-1.5 py-0.5 font-semibold">{bloqueio.motivo || "Bloqueio"}</span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
