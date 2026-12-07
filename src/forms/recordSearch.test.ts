import {
  approvalOf,
  buildSearchIndex,
  certificateIdOf,
  isApproved,
  matchesApproval,
  matchesIndex,
} from "./recordSearch";

const certificate = {
  ZKBE8Xm9DJG: "100/UG256/2026/00007",
  FGagV1Utrdh: "IP-5521",
  ZYKmQ9GPOaF: "Nakato Jane",
  RbrUuKFSqkZ: "2026-11-20T08:00:00.000",
  MOstDqSY0gO: "CF9001234567AB",
  xNCSFrgdUgi: "Health Facility",
  twVlVWM3ffz: "Approved by Dr Okello",
};

describe("record search", () => {
  test("a certificate is found by each of the six fields", () => {
    const index = buildSearchIndex("mccod", certificate);
    expect(matchesIndex(index, "case", "00007")).toBe(true);
    expect(matchesIndex(index, "ip", "ip-5521")).toBe(true);
    expect(matchesIndex(index, "name", "nakato")).toBe(true);
    expect(matchesIndex(index, "nin", "cf9001")).toBe(true);
    expect(matchesIndex(index, "place", "health facility")).toBe(true);
    expect(matchesIndex(index, "case", "nakato")).toBe(false);
  });

  test("date of birth is found however it is written", () => {
    const index = buildSearchIndex("mccod", certificate);
    for (const text of ["2026-11-20", "20/11/2026", "20-11-2026", "20 Nov 2026", "20 nov"]) {
      expect(matchesIndex(index, "dob", text)).toBe(true);
    }
    expect(matchesIndex(index, "dob", "21/11/2026")).toBe(false);
  });

  test("any-field search looks through every field", () => {
    const index = buildSearchIndex("mccod", certificate);
    expect(matchesIndex(index, "all", "cf9001")).toBe(true);
    expect(matchesIndex(index, "all", "ip-5521")).toBe(true);
    expect(matchesIndex(index, "all", "nothing like this")).toBe(false);
    expect(matchesIndex(index, "all", "")).toBe(true);
  });

  test("a perinatal review is searched on its own answers and its certificate", () => {
    const review = {
      ZKBE8Xm9DJG: "017/UG256/2026/00003",
      H34bcwaOliX: "NB-77",
      xpJgWYFpvht: "MK",
      RpkIvgOOZJt: "2026-11-18T06:30:00.000",
      vBw7yUMmNqE: "CM8000000000ZZ",
      LjrdbcFRI1d: "Health Facility",
    };
    const alone = buildSearchIndex("pdr", review);
    expect(matchesIndex(alone, "ip", "nb-77")).toBe(true);
    expect(matchesIndex(alone, "nin", "cm8000")).toBe(true);
    expect(matchesIndex(alone, "dob", "18/11/2026")).toBe(true);
    expect(matchesIndex(alone, "name", "nakato")).toBe(false);

    const linked = buildSearchIndex("pdr", review, certificate);
    expect(matchesIndex(linked, "name", "nakato")).toBe(true);
    expect(matchesIndex(linked, "name", "mk")).toBe(true);
  });

  test("place of death ignores underscores in stored choices", () => {
    const index = buildSearchIndex("mdr", { sng0ADbyiaD: "In_transit_from_Home" });
    expect(matchesIndex(index, "place", "in transit")).toBe(true);
  });

  test("approval comes from the certificate", () => {
    expect(approvalOf("mccod", certificate)).toBe("Approved by Dr Okello");
    expect(approvalOf("pdr", { ZKBE8Xm9DJG: "x" })).toBe("");
    expect(approvalOf("pdr", {}, certificate)).toBe("Approved by Dr Okello");
  });

  test("approved and not approved", () => {
    expect(isApproved("Approved by Dr Okello")).toBe(true);
    expect(isApproved("Not Approved")).toBe(false);
    expect(isApproved("")).toBe(false);
    expect(matchesApproval("Approved by Dr Okello", "approved")).toBe(true);
    expect(matchesApproval("Not Approved", "approved")).toBe(false);
    expect(matchesApproval("", "notApproved")).toBe(true);
    expect(matchesApproval("Approved by X", "notApproved")).toBe(false);
    expect(matchesApproval("anything", "all")).toBe(true);
  });

  test("a review links to its certificate by event id", () => {
    expect(certificateIdOf({ ZkNDFfFSTYg: "AbCdEfGhIjK" })).toBe("AbCdEfGhIjK");
    expect(certificateIdOf({ ZkNDFfFSTYg: "true" })).toBe("");
    expect(certificateIdOf({})).toBe("");
  });
});
