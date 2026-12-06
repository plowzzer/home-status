import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="flex max-w-md flex-col gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight">Gestão de Imóveis</h1>
        <p className="text-muted-foreground">
          Esqueleto da Fase 0. O acesso por login chega na Fase 1.
        </p>
        <Link className="text-primary font-semibold underline-offset-4 hover:underline" href="/teste">
          Ver a tela de teste (ui-sdk, gráfico e banco)
        </Link>
      </div>
    </main>
  );
}
