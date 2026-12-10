import { formatCaseNumber, highestCaseSequence, missingCaseNumber } from "./caseNumbers";

test("blank case numbers are treated as missing", () => {
  expect(missingCaseNumber("")).toBe(true);
  expect(missingCaseNumber("   ")).toBe(true);
  expect(missingCaseNumber(undefined)).toBe(true);
  expect(missingCaseNumber("017/UG256/2026/00001")).toBe(false);
});

test("the next case number follows the highest sequence for that prefix", () => {
  const prefix = "020/MRRH/2026/";
  expect(highestCaseSequence(["020/MRRH/2026/00003", "020/MRRH/2025/00009", "other"], prefix)).toBe(3);
  expect(formatCaseNumber(prefix, 4)).toBe("020/MRRH/2026/00004");
});
