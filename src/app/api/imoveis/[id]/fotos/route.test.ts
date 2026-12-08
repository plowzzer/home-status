import { beforeEach, describe, expect, it, vi } from "vitest";
import { currentUser } from "@/lib/access/session";
import { MAX_PHOTO_BYTES } from "@/lib/photos/limits";
import { addPhoto } from "@/lib/photos/service";
import { POST } from "./route";

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/access/session", () => ({ currentUser: vi.fn() }));
vi.mock("@/lib/photos/service", () => ({ addPhoto: vi.fn(() => ({ ok: true, id: 1 })) }));

const as = (role: "owner" | "staff" | null) => vi.mocked(currentUser).mockResolvedValue(role ? ({ id: 1, role } as never) : null);
const send = (bytes: number, type = "image/jpeg") =>
  POST(new Request("http://x/api/imoveis/1/fotos", { method: "POST", body: new Uint8Array(bytes), headers: { "content-type": type } }), { params: Promise.resolve({ id: "1" }) });

beforeEach(() => {
  vi.mocked(addPhoto).mockClear();
  as("owner");
});

describe("envio de foto", () => {
  it("recusa quem não entrou ou não pode, sem gravar nada", async () => {
    as(null);
    expect((await send(10)).status).toBe(401);
    as("staff");
    expect((await send(10)).status).toBe(403);
    expect(addPhoto).not.toHaveBeenCalled();
  });

  it("recusa o que não se declara imagem e o que passa do tamanho", async () => {
    expect((await send(10, "text/plain")).status).toBe(415);
    expect((await send(MAX_PHOTO_BYTES + 1)).status).toBe(413);
    expect(addPhoto).not.toHaveBeenCalled();
  });

  it("grava o que está dentro das regras", async () => {
    expect((await send(10)).status).toBe(201);
  });
});
