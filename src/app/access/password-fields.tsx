import { Field, TextInput } from "@/components/ui/field";

/** Senha atual, nova senha e repetição: usados em Minha conta e na troca pedida pelo Dono. */
export function PasswordFields() {
  return (
    <>
      <Field label="Senha atual">
        <TextInput name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="Nova senha" hint="Pelo menos 10 caracteres.">
        <TextInput name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label="Repita a nova senha">
        <TextInput name="confirmation" type="password" autoComplete="new-password" required />
      </Field>
    </>
  );
}
