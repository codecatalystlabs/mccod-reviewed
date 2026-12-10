import { canAssignCaseNumber, orgUnitInScope, programAllowsReadOrWrite } from "./recordAccess";

test("a facility under an assigned unit is in scope", () => {
  expect(orgUnitInScope("facility", "/country/district/facility", [{ id: "district" }])).toBe(true);
  expect(orgUnitInScope("other", "/country/other", [{ id: "district" }])).toBe(false);
});

test("assignment is allowed only for records the user can read or write", () => {
  const base = {
    unrestricted: false,
    orgUnitId: "facility",
    orgUnitPath: "/country/district/facility",
    captureUnits: [{ id: "district" }],
    viewUnits: [{ id: "elsewhere" }],
    programAccess: { read: true, write: true, data: { read: true, write: true } },
  };
  expect(canAssignCaseNumber(base)).toBe(true);
  expect(canAssignCaseNumber({ ...base, captureUnits: [], viewUnits: [{ id: "district" }] })).toBe(true);
  expect(canAssignCaseNumber({ ...base, captureUnits: [{ id: "other" }], viewUnits: [{ id: "elsewhere" }] })).toBe(false);
  expect(canAssignCaseNumber({ ...base, programAccess: { read: false, write: false, data: { read: false, write: false } } })).toBe(false);
  expect(programAllowsReadOrWrite({ read: true, write: false, data: { read: true, write: false } })).toBe(true);
});
