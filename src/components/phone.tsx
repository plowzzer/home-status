import { whatsappLink } from "@/lib/domain/guests";
import { maskPhone } from "@/lib/domain/masks";

/** Telefone com atalho para conversar no WhatsApp, quando o texto parece um número. */
export function Phone({ phone }: { phone: string }) {
  if (!phone) return <>—</>;
  const link = whatsappLink(phone);
  return (
    <>
      {maskPhone(phone)}
      {link ? (
        <a href={link} target="_blank" rel="noreferrer" className="text-primary ml-2 font-semibold underline-offset-4 hover:underline">
          WhatsApp
        </a>
      ) : null}
    </>
  );
}
