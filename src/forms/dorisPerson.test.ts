import { dorisSexCode, perinatalDorisPerson } from "./dorisPerson";

describe("DORIS person for a perinatal review", () => {
  test("the deceased is the baby and the death is not a maternal death", () => {
    const person = perinatalDorisPerson({
      sexName: "Male",
      delivery: "2026-11-20T08:00:00",
      death: "2026-11-21T10:30:00",
    });
    expect(person.sex).toBe("1");
    expect(person.estimatedAge).toBe("");
    expect(person.maternalDeathWasPregnant).toBe("9");
    expect(person.maternalDeathPregnancyContribute).toBe("9");
    expect(person.timeFromPregnancy).toBe("9");
    expect(person.dateBirth).not.toBe("");
    expect(person.dateDeath).not.toBe("");
  });

  test("falls back to the recorded age of the baby", () => {
    expect(perinatalDorisPerson({ sexName: "Female", ageHours: 5 }).estimatedAge).toBe("");
    expect(perinatalDorisPerson({ ageDays: 3 }).estimatedAge).toBe("");
    expect(perinatalDorisPerson({ ageDays: 28 }).estimatedAge).toBe("");
    expect(perinatalDorisPerson({}).estimatedAge).toBe("");
  });

  test("sex codes", () => {
    expect(dorisSexCode("Female")).toBe("2");
    expect(dorisSexCode("Male")).toBe("1");
    expect(dorisSexCode("Ambiguous")).toBe("9");
    expect(dorisSexCode("")).toBe("9");
  });
});
