import { CLEANING_ASPECTS, cleanedValue, inspectRecord, inspectRecords, laterDuplicateCopies } from "./dataCleaning";

test("safe cleanup trims spaces, normalises a NIN, and keeps the certificate id", () => {
  expect(cleanedValue("ZKBE8Xm9DJG", " 017 / UG256 / 2026 / 00001 ")).toBe("017/UG256/2026/00001");
  expect(cleanedValue("CupbOInqvJI", " cm 12345678901a ")).toBe("CM12345678901A");
  expect(cleanedValue("ZkNDFfFSTYg", "abcdefghijk:extra")).toBe("abcdefghijk");
  expect(cleanedValue("someField", "TRUE")).toBe("true");
  expect(cleanedValue("FIfoObQJvNp", "  Jane   Doe ")).toBe("Jane Doe");
  expect(cleanedValue("notes", " keep  inner spaces ")).toBe("keep  inner spaces");
});

test("inspection lists fixable cleanups and review-only problems", () => {
  const issues = inspectRecord({
    id: "evt1",
    form: "mdr",
    orgUnit: "ou1",
    caseNumber: "",
    date: "2032-05-14",
    flags: ["Death cannot be before admission."],
    duplicateReason: "Duplicate case number",
    dataValues: [
      { dataElement: "FIfoObQJvNp", value: "  NJ  " },
      { dataElement: "CupbOInqvJI", value: "   " },
    ],
  });
  const kinds = issues.map((issue) => issue.kind).sort();
  expect(kinds).toEqual(
    [
      "blank",
      "correction",
      "duplicate",
      "futureDate",
      "missingCase",
      "spaces",
      "missingPlace",
      "missingNin",
      "missingDistrict",
      "missingIp",
      "missingDeathDate",
    ].sort()
  );
  expect(issues.find((issue) => issue.kind === "spaces")?.changes[0].to).toBe("NJ");
  expect(issues.find((issue) => issue.kind === "blank")?.fixable).toBe(true);
  expect(issues.find((issue) => issue.kind === "duplicate")?.fixable).toBe(false);
  expect(issues.find((issue) => issue.kind === "missingPlace")?.aspect).toBe("completeness");
  expect(issues.find((issue) => issue.kind === "missingPlace")?.fields).toEqual(["sng0ADbyiaD"]);
  expect(issues.find((issue) => issue.kind === "spaces")?.fields).toEqual(["FIfoObQJvNp"]);
});

test("missing sex points at the sex question", () => {
  const issues = inspectRecord({
    id: "evt4",
    form: "cdr",
    orgUnit: "ou1",
    caseNumber: "CDR/OU1/2026/00002",
    date: "2026-05-14",
    dataValues: [
      { dataElement: "GTI7EqoQokL", value: "AB" },
      { dataElement: "VdxRWEF4UPB", value: "Home" },
      { dataElement: "xv0FATnFVms", value: "Kampala" },
      { dataElement: "mfR5fhnOQTA", value: "2026-05-14" },
    ],
  });
  expect(issues.find((issue) => issue.kind === "missingSex")?.fields).toEqual(["Hq6GGFTlHHj"]);
});

test("validity, conformity and accuracy findings are listed for review", () => {
  const issues = inspectRecord({
    id: "evt2",
    form: "mdr",
    orgUnit: "ou1",
    caseNumber: "099/OU1/2024/1",
    date: "2026-05-14",
    certified: false,
    approval: "",
    dataValues: [
      { dataElement: "FIfoObQJvNp", value: "Test case" },
      { dataElement: "CupbOInqvJI", value: "CM123" },
      { dataElement: "sng0ADbyiaD", value: "Home" },
      { dataElement: "FHmHV9mElbD", value: "Kampala" },
      { dataElement: "BRtcz4HV7Ak", value: "IP-1" },
      { dataElement: "WzauwhVOwM0", value: "2026-05-14" },
      { dataElement: "iJqBq0kQtWO", value: "4" },
      { dataElement: "c5kDr80smH8", value: "14/05/2026" },
    ],
  });
  const kinds = issues.map((issue) => issue.kind);
  expect(kinds).toEqual(expect.arrayContaining(["invalidNin", "casePrefix", "caseYear", "ageRange", "testRecord", "uncertified", "dateFormat"]));
  expect(CLEANING_ASPECTS.map((aspect) => aspect.id)).toEqual([
    "completeness",
    "standardization",
    "validity",
    "consistency",
    "uniqueness",
    "integrity",
    "timeliness",
    "conformity",
    "accuracy",
  ]);
});

test("a Linked status is not treated as a broken certificate id", () => {
  const issues = inspectRecord({
    id: "evt3",
    form: "mdr",
    orgUnit: "ou1",
    caseNumber: "020/OU1/2026/00001",
    date: "2026-05-14",
    certified: true,
    approval: "Approved by reviewer",
    dataValues: [
      { dataElement: "FIfoObQJvNp", value: "NJ" },
      { dataElement: "CupbOInqvJI", value: "CM12345678901A" },
      { dataElement: "sng0ADbyiaD", value: "Home" },
      { dataElement: "FHmHV9mElbD", value: "Kampala" },
      { dataElement: "BRtcz4HV7Ak", value: "IP-1" },
      { dataElement: "WzauwhVOwM0", value: "2026-05-14" },
      { dataElement: "ZkNDFfFSTYg", value: "Linked" },
    ],
  });
  expect(issues.map((issue) => issue.kind)).not.toContain("invalidLink");
  expect(issues.map((issue) => issue.kind)).not.toContain("unapproved");
});

test("identical answers at the same facility are listed as exact duplicates", () => {
  const shared = [{ dataElement: "FIfoObQJvNp", value: "NJ" }];
  const issues = inspectRecords([
    { id: "a", form: "mdr", orgUnit: "ou1", caseNumber: "020/OU1/2026/00001", date: "2026-01-01", dataValues: shared },
    { id: "b", form: "mdr", orgUnit: "ou1", caseNumber: "020/OU1/2026/00002", date: "2026-01-02", dataValues: shared },
  ]);
  expect(issues.filter((issue) => issue.kind === "exactDuplicate").map((issue) => issue.recordId).sort()).toEqual(["a", "b"]);
});

test("the earliest record in a duplicate case number group is kept", () => {
  const later = laterDuplicateCopies([
    { id: "b", form: "pdr", orgUnit: "ou", caseNumber: "017/A/1", date: "2026-02-01", dataValues: [] },
    { id: "a", form: "pdr", orgUnit: "ou", caseNumber: "017/A/1", date: "2026-01-01", dataValues: [] },
    { id: "c", form: "pdr", orgUnit: "ou", caseNumber: "017/A/2", date: "2026-01-01", dataValues: [] },
  ]);
  expect(later.map((record) => record.id)).toEqual(["b"]);
});
