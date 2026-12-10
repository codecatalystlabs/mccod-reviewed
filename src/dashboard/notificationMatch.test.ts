import { findPossibleMatches, sharedCaseNumber } from "./notificationMatch";

const note = (over: Partial<{ id: string; caseNumber: string; name: string; nin: string; ip: string; age: string; district: string; date: string; orgUnit: string }> = {}) => ({
  id: over.id || "note1",
  form: "mdn" as const,
  orgUnit: over.orgUnit || "ou1",
  caseNumber: over.caseNumber ?? "",
  date: over.date || "2026-04-02",
  dataValues: [
    { dataElement: "HCbRydAAt1T", value: over.name ?? "Jane Doe" },
    { dataElement: "j9euMjl5QGc", value: over.nin ?? "CM12345678901A" },
    { dataElement: "YNXzLwM2R6p", value: over.ip ?? "IP-22" },
    { dataElement: "rXcIphzS2GV", value: over.age ?? "29" },
    { dataElement: "MwBfsz2pc0j", value: over.district ?? "Kampala" },
  ],
});

const review = (over: Partial<{ id: string; caseNumber: string; name: string; nin: string; ip: string; age: string; district: string; date: string; orgUnit: string }> = {}) => ({
  id: over.id || "rev1",
  form: "mdr" as const,
  orgUnit: over.orgUnit || "ou1",
  caseNumber: over.caseNumber ?? "",
  date: over.date || "2026-04-03",
  dataValues: [
    { dataElement: "FIfoObQJvNp", value: over.name ?? "JD" },
    { dataElement: "CupbOInqvJI", value: over.nin ?? "CM12345678901A" },
    { dataElement: "BRtcz4HV7Ak", value: over.ip ?? "IP-22" },
    { dataElement: "iJqBq0kQtWO", value: over.age ?? "29" },
    { dataElement: "FHmHV9mElbD", value: over.district ?? "Kampala" },
    { dataElement: "WzauwhVOwM0", value: over.date || "2026-04-03" },
  ],
});

test("a notification and review with the same NIN and IP are flagged as a possible pair", () => {
  const matches = findPossibleMatches([note(), review({ nin: "cm 12345678901a" })]);
  expect(matches).toHaveLength(1);
  expect(matches[0].reasons).toEqual(expect.arrayContaining(["Same NIN", "Same IP number", "Name or initials match"]));
});

test("records that already share a case number are not flagged", () => {
  const matches = findPossibleMatches([
    note({ caseNumber: "020/OU1/2026/00001" }),
    review({ caseNumber: "020/OU1/2026/00001" }),
  ]);
  expect(matches).toHaveLength(0);
});

test("a different facility is not treated as the same death", () => {
  expect(findPossibleMatches([note(), review({ orgUnit: "ou2" })])).toHaveLength(0);
});

test("matching parameters are flagged when the case numbers differ", () => {
  const matches = findPossibleMatches([
    note({ caseNumber: "004/OU1/2026/00002" }),
    review({ caseNumber: "020/OU1/2026/00001" }),
  ]);
  expect(matches).toHaveLength(1);
});

test("a perinatal notification matches a review on the mother or newborn IP number", () => {
  const matches = findPossibleMatches([
    {
      id: "pdn1",
      form: "pdn",
      orgUnit: "ou1",
      caseNumber: "",
      date: "2026-05-01",
      dataValues: [
        { dataElement: "ARHfUa6Z9qs", value: "Mary Nambi" },
        { dataElement: "XYcqirdNu2m", value: "NB-9" },
        { dataElement: "ro2ycn9f2UP", value: "Gulu" },
        { dataElement: "f4iqSVSIif1", value: "2026-05-01" },
      ],
    },
    {
      id: "pdr1",
      form: "pdr",
      orgUnit: "ou1",
      caseNumber: "",
      date: "2026-05-02",
      dataValues: [
        { dataElement: "xpJgWYFpvht", value: "MN" },
        { dataElement: "eb82Wa1qOS8", value: "MOM-1" },
        { dataElement: "H34bcwaOliX", value: "NB-9" },
        { dataElement: "t5nTEmlScSt", value: "Gulu" },
        { dataElement: "Dq9aH0aZ2wb", value: "2026-05-02" },
      ],
    },
  ]);
  expect(matches).toHaveLength(1);
  expect(matches[0].reasons).toEqual(expect.arrayContaining(["Same IP number", "Name or initials match"]));
});

test("the review case number is kept when both records already have one", () => {
  expect(sharedCaseNumber("004/OU1/2026/00002", "020/OU1/2026/00001")).toBe("020/OU1/2026/00001");
  expect(sharedCaseNumber("004/OU1/2026/00002", "")).toBe("004/OU1/2026/00002");
});
