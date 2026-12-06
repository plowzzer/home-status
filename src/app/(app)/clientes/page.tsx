import { Suspense } from "react";
import { CustomerDirectory } from "./directory";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Customers({ searchParams }: PageProps<"/clientes">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/clientes">, "searchParams">) {
  const sp = await searchParams;
  return <CustomerDirectory search={typeof sp.q === "string" ? sp.q : ""} />;
}
