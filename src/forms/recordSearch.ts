import moment from "moment";
import { FormId } from "./types";

/**
 * Searching saved death records, on the form lists and on the dashboard.
 *
 * A review (maternal, perinatal, child) keeps its own answers, and the ICD-11
 * certificate is a separate record linked to it. The certificate holds the
 * approval, and often the name, date of birth and place of death, so a review is
 * searched on both its own answers and those of its linked certificate.
 */
export type SearchField = "all" | "case" | "ip" | "name" | "dob" | "nin" | "place";
export type SearchKey = Exclude<SearchField, "all">;
export type ApprovalFilter = "all" | "approved" | "notApproved";

export const SEARCH_FIELDS: { value: SearchField; label: string }[] = [
  { value: "all", label: "Any of these" },
  { value: "case", label: "National case number" },
  { value: "ip", label: "IP number" },
  { value: "name", label: "Name" },
  { value: "dob", label: "Date of birth" },
  { value: "nin", label: "NIN" },
  { value: "place", label: "Place of death" },
];

export const APPROVAL_OPTIONS: { value: ApprovalFilter; label: string }[] = [
  { value: "all", label: "Any approval" },
  { value: "approved", label: "Approved" },
  { value: "notApproved", label: "Not approved" },
];

export const APPROVAL_DE = "twVlVWM3ffz";
const LINKED_CERTIFICATE_DE = "ZkNDFfFSTYg";

/** The data elements searched for each field, per form (DHIS2 UIDs). */
const CASE = ["ZKBE8Xm9DJG", "itNUbtIXfCT"];
const CERTIFICATE: Record<SearchKey, string[]> = {
  case: CASE,
  ip: ["FGagV1Utrdh"],
  name: ["ZYKmQ9GPOaF"],
  dob: ["RbrUuKFSqkZ"],
  nin: ["MOstDqSY0gO"],
  place: ["xNCSFrgdUgi"],
};

const OWN: Record<FormId, Record<SearchKey, string[]>> = {
  mdr: {
    case: CASE,
    ip: ["BRtcz4HV7Ak"],
    name: ["FIfoObQJvNp"],
    dob: [],
    nin: ["CupbOInqvJI"],
    place: ["sng0ADbyiaD"],
  },
  pdr: {
    case: CASE,
    ip: ["H34bcwaOliX"],
    name: ["xpJgWYFpvht"],
    dob: ["RpkIvgOOZJt"], // the baby is born at delivery
    nin: ["vBw7yUMmNqE"], // the mother's NIN
    place: ["LjrdbcFRI1d"],
  },
  cdr: {
    case: CASE,
    ip: [],
    name: ["GTI7EqoQokL"],
    dob: [],
    nin: [],
    place: ["VdxRWEF4UPB"],
  },
  mccod: CERTIFICATE,
  mdn: {
    case: CASE,
    ip: ["YNXzLwM2R6p"],
    name: ["HCbRydAAt1T"],
    dob: [],
    nin: ["j9euMjl5QGc"],
    place: [],
  },
  pdn: {
    case: ["uSXwOjWCZs1", ...CASE],
    ip: ["XYcqirdNu2m"],
    name: ["ARHfUa6Z9qs"],
    dob: ["f4iqSVSIif1"],
    nin: [],
    place: [],
  },
};

/** Place-of-death answers are coded; the list searches the readable name as well. */
export const PLACE_DES = ["sng0ADbyiaD", "LjrdbcFRI1d", "VdxRWEF4UPB", "xNCSFrgdUgi"];

const KEYS: SearchKey[] = ["case", "ip", "name", "dob", "nin", "place"];

export type Values = Record<string, string | undefined>;
export type SearchIndex = Record<SearchKey, string>;

const clean = (text: string) => text.replace(/_/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

/** A date is searchable as it is stored and as people write it. */
const dateForms = (raw: string): string[] => {
  const m = moment(raw);
  if (!m.isValid()) return [raw];
  return [raw, m.format("YYYY-MM-DD"), m.format("DD/MM/YYYY"), m.format("DD-MM-YYYY"), m.format("D MMM YYYY"), m.format("DD MMM YYYY")];
};

const textOf = (key: SearchKey, ids: string[], values: Values): string[] => {
  const out: string[] = [];
  for (const id of ids) {
    const raw = values[id];
    if (raw === undefined || raw === null || String(raw).trim() === "") continue;
    out.push(...(key === "dob" ? dateForms(String(raw)) : [String(raw)]));
  }
  return out;
};

/** The lower-case text each search field is matched against for one record. */
export const buildSearchIndex = (form: FormId, values: Values, certificate?: Values | null): SearchIndex => {
  const index = {} as SearchIndex;
  for (const key of KEYS) {
    const parts = textOf(key, OWN[form][key], values);
    if (form !== "mccod" && certificate) parts.push(...textOf(key, CERTIFICATE[key], certificate));
    index[key] = clean(parts.join(" | "));
  }
  return index;
};

/** The approval note of a record: its own for a certificate, the linked certificate's for a review. */
export const approvalOf = (form: FormId, values: Values, certificate?: Values | null): string =>
  String((form === "mccod" ? values[APPROVAL_DE] : certificate?.[APPROVAL_DE]) ?? "").trim();

/** "Approved by <name>" is approved; "Not Approved", nothing yet, or no certificate is not. */
export const isApproved = (approval: string) => /^approved/i.test(approval.trim());

export const matchesApproval = (approval: string, filter: ApprovalFilter) =>
  filter === "all" || (filter === "approved" ? isApproved(approval) : !isApproved(approval));

export const matchesIndex = (index: SearchIndex, field: SearchField, text: string, approval = "") => {
  const q = clean(text);
  if (!q) return true;
  if (field !== "all") return index[field].includes(q);
  return KEYS.some((key) => index[key].includes(q)) || clean(approval).includes(q);
};

/** The linked certificate's event id on a review, when it has one. */
export const certificateIdOf = (values: Values): string => {
  const linked = String(values[LINKED_CERTIFICATE_DE] ?? "").trim();
  return linked.length === 11 && !/^(true|false|1|0|yes|no)$/i.test(linked) ? linked : "";
};

export const valuesFromEvent = (event: { dataValues?: { dataElement: string; value: string }[] } | null | undefined): Values => {
  const out: Values = {};
  for (const dv of event?.dataValues || []) out[dv.dataElement] = dv.value;
  return out;
};

export interface SearchState {
  field: SearchField;
  text: string;
  approval: ApprovalFilter;
}

export const emptySearch: SearchState = { field: "all", text: "", approval: "all" };
export const searchIsActive = (s: SearchState) => !!s.text.trim() || s.approval !== "all";
