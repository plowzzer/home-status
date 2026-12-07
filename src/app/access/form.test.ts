import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Form } from "./form";

describe("Form", () => {
  it("um envio antes de o JavaScript carregar vai por POST, nunca por GET com senha na URL", () => {
    // O arquivo é .ts (o Vitest só roda *.test.ts), sem JSX: por isso os filhos vão por prop.
    // eslint-disable-next-line react/no-children-prop
    const html = renderToString(createElement(Form, { action: async () => ({}), buttonLabel: "Entrar", children: createElement("input", { name: "password", type: "password" }) }));
    expect(html).toMatch(/<form[^>]*method="post"/);
  });
});
