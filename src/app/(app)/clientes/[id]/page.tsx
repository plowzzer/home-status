import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CustomerDirectory } from "../directory";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function CustomerPage({ params, searchParams }: PageProps<"/clientes/[id]">) {
  return (
    <Suspense>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/clientes/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const customerId = Number(id);
  if (!Number.isInteger(customerId)) notFound();
  const sp = await searchParams;
  return <CustomerDirectory selectedId={customerId} search={typeof sp.q === "string" ? sp.q : ""} />;
}
