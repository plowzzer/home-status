import type { Metadata } from "next";
import { Building2 } from "lucide-react";

// Os links de convite e recuperação trazem o token na URL: nada deles pode vazar pelo Referer.
export const metadata: Metadata = { referrer: "no-referrer" };

export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl">
            <Building2 className="size-5" aria-hidden />
          </span>
          Gestão de Imóveis
        </div>
        <div className="bg-card flex flex-col gap-5 rounded-3xl border p-6 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
