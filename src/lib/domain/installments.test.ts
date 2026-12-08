import { describe, expect, it } from "vitest";
import { addMonths, allocate, monthlyInstallments, reschedule, validateInstallments } from "./installments";

const dates = (list: { dueDate: string }[]) => list.map((i) => i.dueDate);

describe("addMonths", () => {
  it("mantém o dia e encurta no fim do mês, sem arrastar o dia para os seguintes", () => {
    expect(addMonths("2027-03-15", 2)).toBe("2027-05-15");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2027-01-31", 2)).toBe("2027-03-31");
    expect(addMonths("2027-11-10", 3)).toBe("2028-02-10");
  });
});

describe("monthlyInstallments", () => {
  it("uma por mês, a primeira na entrada", () => {
    const list = monthlyInstallments("2027-03-15", "2027-06-15", 300000);
    expect(dates(list)).toEqual(["2027-03-15", "2027-04-15", "2027-05-15"]);
    expect(list.every((i) => i.amountCents === 300000)).toBe(true);
  });

  it("o mês começado gera parcela cheia", () => {
    expect(dates(monthlyInstallments("2027-03-15", "2027-06-30", 100))).toEqual(["2027-03-15", "2027-04-15", "2027-05-15", "2027-06-15"]);
  });
});

describe("reschedule", () => {
  const contract = monthlyInstallments("2027-03-15", "2027-07-15", 300000);

  it("saindo antes, tira os meses que deixaram de existir", () => {
    expect(dates(reschedule(contract, { checkIn: "2027-03-15", from: "2027-07-15", to: "2027-04-30" }, 300000))).toEqual(["2027-03-15", "2027-04-15"]);
  });

  it("encurtando, não apaga a única parcela de um contrato", () => {
    const single = [{ dueDate: "2027-03-01", amountCents: 100 }];
    expect(reschedule(single, { checkIn: "2027-03-01", from: "2027-05-01", to: "2027-04-01" }, 100)).toEqual(single);
  });

  it("ficando mais, acrescenta pelo valor do mês e não mexe no que já estava", () => {
    const edited = [{ dueDate: "2027-03-15", amountCents: 100 }, ...contract.slice(1)];
    const list = reschedule(edited, { checkIn: "2027-03-15", from: "2027-07-15", to: "2027-09-15" }, 350000);
    expect(dates(list)).toEqual(["2027-03-15", "2027-04-15", "2027-05-15", "2027-06-15", "2027-07-15", "2027-08-15"]);
    expect(list[0].amountCents).toBe(100);
    expect(list.at(-1)?.amountCents).toBe(350000);
  });

  it("segue a data de vencimento que foi mudada", () => {
    const postpaid = contract.map((i) => ({ ...i, dueDate: addMonths(i.dueDate, 1) }));
    expect(dates(reschedule(postpaid, { checkIn: "2027-03-15", from: "2027-07-15", to: "2027-07-15" }, 1))).toEqual(dates(postpaid));
    expect(reschedule(postpaid, { checkIn: "2027-03-15", from: "2027-07-15", to: "2027-08-15" }, 1).at(-1)?.dueDate).toBe("2027-08-15");
  });

  it("não perde o dia 31 depois de um mês curto", () => {
    const list = monthlyInstallments("2027-01-31", "2027-03-01", 100);
    expect(dates(list)).toEqual(["2027-01-31", "2027-02-28"]);
    expect(reschedule(list, { checkIn: "2027-01-31", from: "2027-03-01", to: "2027-04-01" }, 100).at(-1)?.dueDate).toBe("2027-03-31");
  });
});

describe("allocate", () => {
  const list = monthlyInstallments("2027-03-15", "2027-06-15", 300000);
  const statuses = (paid: number, today: string) => allocate(list, paid, today).map((i) => [i.status, i.remainingCents]);

  it("quita da mais antiga em diante, com pagamento parcial", () => {
    expect(statuses(400000, "2027-05-01")).toEqual([
      ["paid", 0],
      ["late", 200000],
      ["upcoming", 300000],
    ]);
  });

  it("no dia do vencimento ainda não está atrasada", () => {
    expect(statuses(0, "2027-03-15")[0]).toEqual(["upcoming", 300000]);
    expect(statuses(0, "2027-03-16")[0]).toEqual(["late", 300000]);
  });

  it("ordena por vencimento, e dinheiro a mais ou a menos que zero não estraga nada", () => {
    expect(allocate([...list].reverse(), 300000, "2027-01-01")[0]).toMatchObject({ dueDate: "2027-03-15", status: "paid" });
    expect(statuses(-5000, "2027-01-01")[0]).toEqual(["upcoming", 300000]);
    expect(statuses(999999999, "2027-01-01").every(([s]) => s === "paid")).toBe(true);
  });
});

describe("validateInstallments", () => {
  it("recusa data ou valor inválidos e listas longas demais", () => {
    expect(validateInstallments([{ dueDate: "2027-03-15", amountCents: 1 }])).toBeNull();
    expect(validateInstallments([{ dueDate: "2027-02-30", amountCents: 1 }])).toMatch(/data/);
    expect(validateInstallments([{ dueDate: "2027-03-15", amountCents: 0 }])).toMatch(/valor/);
    expect(validateInstallments(Array.from({ length: 121 }, () => ({ dueDate: "2027-03-15", amountCents: 1 })))).toMatch(/120/);
  });
});
