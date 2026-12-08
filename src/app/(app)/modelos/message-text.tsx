"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";

const PREVIEW_LENGTH = 200;

/** O texto do modelo, com as quebras de linha. Se for longo, começa resumido e abre a pedido. */
export function MessageText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  // Por caractere, e não por `slice`, para não partir um emoji ao meio.
  const characters = Array.from(text);
  const long = characters.length > PREVIEW_LENGTH;
  return (
    <div className="flex flex-col items-start gap-2">
      <p id={id} className="text-muted-foreground w-full whitespace-pre-wrap wrap-break-word">
        {long && !open ? `${characters.slice(0, PREVIEW_LENGTH).join("").trimEnd()}…` : text}
      </p>
      {long ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="text-primary focus-visible:ring-ring/40 inline-flex min-h-8 items-center gap-1 rounded-md font-semibold outline-none hover:underline focus-visible:ring-4"
        >
          {open ? "Ver menos" : "Ver mais"}
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
