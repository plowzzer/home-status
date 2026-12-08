import { Suspense } from "react";
import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { requireAccess } from "@/lib/access/session";
import { SettingsTabs } from "../tabs";
import { ImportForm } from "./import-form";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Backup() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAccess("settings", "write");
  return (
    <div className="flex flex-col gap-8">
      <SettingsTabs current="/configuracoes/backup" />
      <section className="bg-card flex flex-col items-start gap-3 rounded-lg border p-4" aria-labelledby="export">
        <h2 id="export" className="font-bold">
          Exportar
        </h2>
        <p className="text-muted-foreground text-sm">
          Um arquivo <code>.tar.gz</code> com todas as informações: imóveis, reservas, clientes, financeiro, modelos, usuários e fotos. Ele tem dados pessoais e senhas de
          acesso aos imóveis: guarde em lugar seguro.
        </p>
        {/* Link comum, e não <Link>: é um download, não uma navegação. */}
        <a href="/api/backup" download className={buttonVariants({ size: "pill" })}>
          <Download aria-hidden /> Exportar backup
        </a>
      </section>
      <section className="bg-card flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="import">
        <h2 id="import" className="font-bold">
          Importar
        </h2>
        <p className="text-muted-foreground text-sm">
          <strong className="text-destructive">Substitui tudo</strong> o que está no sistema pelo conteúdo do arquivo, inclusive usuários e senhas. Todos precisam entrar
          de novo. Antes de trocar, uma cópia dos dados atuais é guardada no servidor, ao lado do banco (<code>antes-de-importar.tar.gz</code>).
        </p>
        <ImportForm />
      </section>
    </div>
  );
}
