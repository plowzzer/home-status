import { beforeEach, describe, expect, it } from "vitest";
import * as calendar from "@/lib/calendar/service";
import { addCompanion } from "@/lib/guests/service";
import * as messages from "@/lib/messages/service";
import { baseReservation, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { createSuggestedStages, getBoard, moveCard, moveStage, removeStage, saveStage, setCardClosed, setTaskDone } from "./service";

const TODAY = "2026-12-07";
let s: Scenario;
let reservationId: number;
beforeEach(() => {
  s = newScenario();
  reservationId = ok(calendar.createReservation(s.db, s.owner, baseReservation(s.houseId, "2026-12-20", "2026-12-23"))).id;
  ok(createSuggestedStages(s.db, s.owner, s.houseId));
});

const board = () => ok(getBoard(s.db, s.owner, s.houseId, TODAY));
const card = () => board().cards.find((c) => c.reservationId === reservationId);

describe("esteira", () => {
  it("cada imóvel tem a sua esteira e a reserva nova começa na primeira etapa", () => {
    expect(board().stages.map((e) => e.name)[0]).toBe("Reservou");
    expect(card()?.stageId).toBe(board().stages[0].id);
    expect(ok(getBoard(s.db, s.owner, s.apartmentId, TODAY)).stages).toEqual([]);
  });

  it("aplicar a sugestão de novo não duplica", () => {
    ok(createSuggestedStages(s.db, s.owner, s.houseId));
    expect(board().stages).toHaveLength(5);
  });

  it("fica de fora a cancelada e a que saiu há muito e nunca foi movida", () => {
    const old = ok(calendar.createReservation(s.db, s.owner, baseReservation(s.houseId, "2026-10-01", "2026-10-03"))).id;
    expect(board().cards.map((c) => c.reservationId)).toEqual([reservationId]);
    ok(moveCard(s.db, s.owner, old, board().stages[3].id));
    expect(board().cards).toHaveLength(2);
    ok(calendar.registerCancellation(s.db, s.owner, reservationId, { cancelledBy: "guest", date: TODAY, retainedAmountCents: 0 }));
    expect(card()).toBeUndefined();
  });

  it("move, encerra e reabre na mesma etapa", () => {
    const target = board().stages[2].id;
    ok(moveCard(s.db, s.manager, reservationId, target));
    ok(setCardClosed(s.db, s.manager, reservationId, true));
    expect(card()).toBeUndefined();
    expect(board().closed.map((c) => c.reservationId)).toEqual([reservationId]);
    ok(setCardClosed(s.db, s.manager, reservationId, false));
    expect(card()?.stageId).toBe(target);
  });

  it("não aceita etapa nem tarefa de outro imóvel", () => {
    ok(createSuggestedStages(s.db, s.owner, s.apartmentId));
    const other = ok(getBoard(s.db, s.owner, s.apartmentId, TODAY)).stages[0];
    expect(moveCard(s.db, s.owner, reservationId, other.id)).toMatchObject({ reason: "not_found" });
    expect(setTaskDone(s.db, s.owner, reservationId, other.tasks[0].id, true)).toMatchObject({ reason: "not_found" });
  });
});

describe("mensagem da etapa", () => {
  it("preenche os acompanhantes e a lista de hóspedes", () => {
    ok(addCompanion(s.db, s.owner, reservationId, { name: "João Pereira", document: "", birthDate: "" }));
    const templateId = ok(messages.createTemplate(s.db, s.owner, { propertyId: s.houseId, title: "Portaria", text: "{acompanhantes}\n{lista_de_hospedes}" })).id;
    const stage = board().stages[0];
    ok(saveStage(s.db, s.owner, s.houseId, { name: stage.name, tasks: "", templateId }, stage.id));
    expect(card()?.message?.text).toBe("1. João Pereira\n1. João Pereira");
  });
});

describe("limites", () => {
  it("encerrada só aparece na lista até 90 dias depois da saída", () => {
    ok(setCardClosed(s.db, s.owner, reservationId, true));
    expect(ok(getBoard(s.db, s.owner, s.houseId, "2027-03-23")).closed).toHaveLength(1);
    expect(ok(getBoard(s.db, s.owner, s.houseId, "2027-03-24")).closed).toHaveLength(0);
  });

  it("não passa de 12 etapas", () => {
    const add = (name: string) => saveStage(s.db, s.owner, s.houseId, { name, tasks: "", templateId: null });
    for (let i = board().stages.length; i < 12; i++) ok(add(`Etapa ${i}`));
    expect(add("Treze")).toMatchObject({ ok: false });
  });

  it("empurrar a primeira para antes ou a última para depois não muda nada", () => {
    const before = board().stages.map((e) => e.id);
    ok(moveStage(s.db, s.owner, before[0], -1));
    ok(moveStage(s.db, s.owner, before[before.length - 1], 1));
    expect(board().stages.map((e) => e.id)).toEqual(before);
  });
});

describe("tarefas e mensagem", () => {
  it("editar a etapa mantém o que foi marcado nas tarefas que não mudaram", () => {
    const stage = board().stages[0];
    ok(setTaskDone(s.db, s.owner, reservationId, stage.tasks[1].id, true));
    ok(saveStage(s.db, s.owner, s.houseId, { name: "Fechou", tasks: `Nova\n${stage.tasks[1].title}\n\n`, templateId: null }, stage.id));
    const after = board().stages[0];
    expect(after.name).toBe("Fechou");
    expect(after.tasks.map((t) => t.title)).toEqual(["Nova", stage.tasks[1].title]);
    expect(card()?.doneTaskIds).toEqual([stage.tasks[1].id]);
  });

  it("o cartão traz o modelo da etapa preenchido, e apagar o modelo só desliga", () => {
    const templateId = ok(messages.createTemplate(s.db, s.owner, { propertyId: s.houseId, title: "Oi", text: "Entrada {entrada} às {checkin} em {imovel}" })).id;
    const stage = board().stages[0];
    ok(saveStage(s.db, s.owner, s.houseId, { name: stage.name, tasks: "", templateId }, stage.id));
    expect(card()?.message).toEqual({ title: "Oi", text: "Entrada 20/12/2026 às 15:00 em Casa da Praia" });
    expect(saveStage(s.db, s.owner, s.apartmentId, { name: "X", tasks: "", templateId })).toMatchObject({ reason: "not_found" });
    ok(messages.removeTemplate(s.db, s.owner, templateId));
    expect(card()?.message).toBeNull();
  });
});

describe("etapas", () => {
  it("reordena, e remover devolve os cartões para a primeira", () => {
    const [first, second] = board().stages;
    ok(moveStage(s.db, s.owner, second.id, -1));
    expect(board().stages[0].id).toBe(second.id);
    ok(moveCard(s.db, s.owner, reservationId, first.id));
    ok(removeStage(s.db, s.owner, first.id));
    expect(card()?.stageId).toBe(second.id);
  });

  it("só o Dono edita; Gestor usa; Equipe não vê", () => {
    const stage = board().stages[0];
    for (const actor of [s.manager, s.staff]) {
      expect(saveStage(s.db, actor, s.houseId, { name: "X", tasks: "", templateId: null })).toMatchObject({ reason: "no_permission" });
      expect(removeStage(s.db, actor, stage.id)).toMatchObject({ reason: "no_permission" });
      expect(createSuggestedStages(s.db, actor, s.apartmentId)).toMatchObject({ reason: "no_permission" });
    }
    expect(getBoard(s.db, s.manager, s.houseId, TODAY).ok).toBe(true);
    expect(getBoard(s.db, s.staff, s.houseId, TODAY)).toMatchObject({ reason: "no_permission" });
    expect(moveCard(s.db, s.staff, reservationId, stage.id)).toMatchObject({ reason: "no_permission" });
  });
});
