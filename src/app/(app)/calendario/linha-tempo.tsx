import Link from "next/link";
import type { Data } from "@/lib/dominio/datas";
import type { DiaDoCalendario } from "@/lib/dominio/calendario";

export function LinhaDoTempo({
  linhas,
  hoje,
  hrefDoDia,
}: {
  linhas: { id: number; nome: string; dias: DiaDoCalendario[] }[];
  hoje: Data;
  hrefDoDia: (imovelId: number, d: Data) => string;
}) {
  const dias = linhas[0]?.dias ?? [];
  return (
    <div className="bg-card overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="bg-card sticky left-0 z-10 min-w-36 border-r border-b px-3 py-2 text-left font-semibold">Imóvel</th>
            {dias.map((d) => (
              <th key={d.data} className={`border-b px-0 py-2 text-center font-semibold ${d.data === hoje ? "text-primary" : "text-muted-foreground"}`}>
                {Number(d.data.slice(8))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id}>
              <th scope="row" className="bg-card sticky left-0 z-10 border-r border-b px-3 py-2 text-left font-semibold">
                {l.nome}
              </th>
              {l.dias.map((d) => (
                <td key={d.data} className="border-b p-0">
                  <Link
                    href={hrefDoDia(l.id, d.data)}
                    aria-label={`${l.nome}, dia ${Number(d.data.slice(8))}, ${d.noite ? (d.noite.tipo === "reserva" ? "reservado" : "bloqueado") : "livre"}`}
                    className={[
                      "block h-9 min-w-6 border-r transition-opacity hover:opacity-70",
                      d.noite?.tipo === "reserva" ? "bg-primary" : d.noite?.tipo === "bloqueio" ? "bg-foreground/40" : "",
                    ].join(" ")}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
