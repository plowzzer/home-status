import Link from "next/link";
import { Campo, Entrada } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoPedirRecuperacao } from "@/app/acesso/actions";

export default function PaginaRecuperar() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Recuperar senha</h1>
        <p className="text-muted-foreground text-sm">Informe seu e-mail para receber um link de redefinição.</p>
      </div>
      <Formulario action={acaoPedirRecuperacao} rotuloBotao="Enviar link">
        <Campo rotulo="E-mail">
          <Entrada name="email" type="email" autoComplete="username" required autoFocus />
        </Campo>
      </Formulario>
      <Link href="/entrar" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
        Voltar ao login
      </Link>
    </>
  );
}
