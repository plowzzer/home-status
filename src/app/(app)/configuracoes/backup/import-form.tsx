"use client";

import { useState, type FormEvent } from "react";
import { CircleAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";

export function ImportForm() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/gzip", "X-Password": encodeURIComponent(String(data.get("current"))) },
        body: data.get("file") as File,
      });
      if (response.ok) {
        // Carga completa: a sessão acabou e nada do que está em memória vale mais.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/entrar?restored=1");
        return;
      }
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Não foi possível importar. Nada foi alterado.");
    } catch {
      setError("O envio falhou. Confira a conexão e veja se os dados mudaram antes de tentar de novo.");
    }
    setPending(false);
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex max-w-sm flex-col gap-4">
      <Field label="Arquivo de backup">
        <input
          type="file"
          name="file"
          accept=".tar.gz,.tgz,application/gzip"
          required
          className="file:bg-secondary file:text-secondary-foreground text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-2 file:font-semibold"
        />
      </Field>
      <Field label="Sua senha atual">
        <TextInput name="current" type="password" autoComplete="current-password" required />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" required className="mt-0.5 size-4" />
        Entendo que os dados atuais serão substituídos.
      </label>
      {error ? (
        <p role="alert" className="text-destructive flex items-start gap-2 text-sm font-semibold">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      ) : null}
      <Button type="submit" variant="outline" size="lg" disabled={pending} className="h-11 rounded-md">
        <Upload aria-hidden /> {pending ? "Importando…" : "Importar backup"}
      </Button>
    </form>
  );
}
