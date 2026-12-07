import { estimatedBirthDateFromAge } from "./certificate";

describe("estimatedBirthDateFromAge", () => {
  it("subtracts mother's age from the current year and formats as YYYY-01-01", () => {
    expect(estimatedBirthDateFromAge(25, 2026)).toBe("2001-01-01");
    expect(estimatedBirthDateFromAge("34", 2026)).toBe("1992-01-01");
    expect(estimatedBirthDateFromAge(19.8, 2026)).toBe("2007-01-01");
  });

  it("returns undefined for blank or invalid ages", () => {
    expect(estimatedBirthDateFromAge(undefined, 2026)).toBeUndefined();
    expect(estimatedBirthDateFromAge("", 2026)).toBeUndefined();
    expect(estimatedBirthDateFromAge(-5, 2026)).toBeUndefined();
    expect(estimatedBirthDateFromAge("abc", 2026)).toBeUndefined();
    expect(estimatedBirthDateFromAge(200, 2026)).toBeUndefined();
  });
});
