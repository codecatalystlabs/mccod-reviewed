import moment from "moment";
import { FormId } from "../forms/types";
import { fieldIndex } from "../forms/registry";
import { fromDhis2DeId, toDhis2DeId } from "../forms/pendingDataElements";
import { validateReviewForm } from "../forms/reviewValidation";

export type CleaningAspect =
  | "completeness"
  | "standardization"
  | "validity"
  | "consistency"
  | "uniqueness"
  | "integrity"
  | "timeliness"
  | "conformity"
  | "accuracy";

export type CleaningKind =
  | "spaces"
  | "blank"
  | "nin"
  | "link"
  | "boolean"
  | "missingCase"
  | "missingName"
  | "missingDate"
  | "missingPlace"
  | "missingSex"
  | "duplicate"
  | "correction"
  | "futureDate"
  | "empty"
  | "invalidNin"
  | "invalidDate"
  | "oldDate"
  | "invalidLink"
  | "unlinked"
  | "uncertified"
  | "unapproved"
  | "overdue"
  | "caseFormat"
  | "placeholder"
  | "ageRange"
  | "notNumber"
  | "control"
  | "dateFormat"
  | "missingNin"
  | "missingDistrict"
  | "missingIp"
  | "missingCause"
  | "missingDeathDate"
  | "casePrefix"
  | "caseYear"
  | "dateOrder"
  | "exactDuplicate"
  | "orphanLink"
  | "repeatedField"
  | "testRecord"
  | "negative";

export interface CleaningChange {
  dataElement: string;
  from: string;
  to: string | null;
}

export interface CleaningRecord {
  id: string;
  form: FormId;
  orgUnit: string;
  caseNumber: string;
  date: string;
  updatedAt?: string;
  flags?: string[];
  duplicateReason?: string;
  certified?: boolean | null;
  overdue?: boolean;
  unlinkedNotification?: boolean;
  approval?: string;
  dataValues: { dataElement: string; value: string }[];
}

export interface CleaningIssue {
  key: string;
  recordId: string;
  form: FormId;
  orgUnit: string;
  caseNumber: string;
  kind: CleaningKind;
  aspect: CleaningAspect;
  label: string;
  detail: string;
  fixable: boolean;
  changes: CleaningChange[];
  /** Form questions that hold this issue, in the order they should be opened. */
  fields: string[];
}

const CASE_FIELDS = new Set(["ZKBE8Xm9DJG", "uSXwOjWCZs1", "itNUbtIXfCT"]);
const NAME_FIELDS = new Set([
  "FIfoObQJvNp",
  "xpJgWYFpvht",
  "ZYKmQ9GPOaF",
  "HCbRydAAt1T",
  "ARHfUa6Z9qs",
  "GTI7EqoQokL",
]);
const IP_FIELDS = new Set(["BRtcz4HV7Ak", "H34bcwaOliX", "FGagV1Utrdh", "YNXzLwM2R6p", "XYcqirdNu2m"]);
const NIN_FIELDS = new Set(["CupbOInqvJI", "MOstDqSY0gO", "vBw7yUMmNqE", "j9euMjl5QGc"]);
const LINKED_FIELD = "ZkNDFfFSTYg";

export const CLEANING_LABEL: Record<CleaningKind, string> = {
  spaces: "Extra spaces",
  blank: "Blank value stored as spaces",
  nin: "NIN spacing or case",
  link: "Linked certificate id",
  boolean: "Yes/No stored in a different form",
  missingCase: "Missing case number",
  missingName: "Missing name",
  missingDate: "Missing event date",
  missingPlace: "Missing place of death",
  missingSex: "Missing sex",
  duplicate: "Possible duplicate",
  correction: "Needs correction",
  futureDate: "Date in the future",
  empty: "No answers saved",
  invalidNin: "NIN is not 14 characters",
  invalidDate: "Date cannot be read",
  oldDate: "Date is before 1990",
  invalidLink: "Linked certificate id is not valid",
  unlinked: "Notification has no matching review",
  uncertified: "Missing ICD-11 certification",
  unapproved: "Certificate is not approved",
  overdue: "Child review is overdue",
  caseFormat: "Case number format",
  placeholder: "Placeholder text",
  ageRange: "Age is outside the expected range",
  notNumber: "Number field is not a number",
  control: "Hidden control characters",
  dateFormat: "Date is not stored as year-month-day",
  missingNin: "Missing NIN",
  missingDistrict: "Missing district",
  missingIp: "Missing IP number",
  missingCause: "Missing cause of death",
  missingDeathDate: "Missing date of death",
  casePrefix: "Case number prefix does not match the form",
  caseYear: "Case number year does not match the event year",
  dateOrder: "Dates are out of order",
  exactDuplicate: "Same answers saved more than once",
  orphanLink: "Linked certificate is not in this period",
  repeatedField: "The same field is stored twice",
  testRecord: "Looks like a test record",
  negative: "Negative number",
};

export const KIND_ASPECT: Record<CleaningKind, CleaningAspect> = {
  spaces: "standardization",
  blank: "standardization",
  nin: "standardization",
  link: "integrity",
  boolean: "standardization",
  missingCase: "completeness",
  missingName: "completeness",
  missingDate: "completeness",
  missingPlace: "completeness",
  missingSex: "completeness",
  duplicate: "uniqueness",
  correction: "consistency",
  futureDate: "timeliness",
  empty: "completeness",
  invalidNin: "validity",
  invalidDate: "validity",
  oldDate: "timeliness",
  invalidLink: "integrity",
  unlinked: "integrity",
  uncertified: "completeness",
  unapproved: "accuracy",
  overdue: "timeliness",
  caseFormat: "conformity",
  placeholder: "accuracy",
  ageRange: "validity",
  notNumber: "validity",
  control: "standardization",
  dateFormat: "standardization",
  missingNin: "completeness",
  missingDistrict: "completeness",
  missingIp: "completeness",
  missingCause: "completeness",
  missingDeathDate: "completeness",
  casePrefix: "conformity",
  caseYear: "consistency",
  dateOrder: "consistency",
  exactDuplicate: "uniqueness",
  orphanLink: "integrity",
  repeatedField: "integrity",
  testRecord: "accuracy",
  negative: "validity",
};

export const CLEANING_ASPECTS: { id: CleaningAspect; title: string; detail: string }[] = [
  { id: "completeness", title: "Completeness", detail: "Case number, name, NIN, IP number, district, event date, date of death, place of death, sex, cause of death, certification, and records with no answers." },
  { id: "standardization", title: "Standardization", detail: "Extra spaces, blank values stored as spaces, hidden characters, NIN spacing and case, boolean spelling, and dates stored in different formats." },
  { id: "validity", title: "Validity", detail: "NINs that are not 14 characters, dates that cannot be read, ages and measures outside range, negative numbers, and values that are not numeric." },
  { id: "consistency", title: "Consistency", detail: "Answers that break a rule the form would block, dates out of order, and a case-number year that does not match the event year." },
  { id: "uniqueness", title: "Uniqueness", detail: "The same facility and form sharing a case number, NIN, or IP number, and records whose answers are identical." },
  { id: "integrity", title: "Integrity", detail: "Linked certificate ids, certificates that are missing from the loaded period, repeated fields, and notifications with no matching review." },
  { id: "timeliness", title: "Timeliness", detail: "Dates in the future, dates before 1990, and overdue child reviews." },
  { id: "conformity", title: "Conformity", detail: "Case numbers that do not follow the national format or the form prefix." },
  { id: "accuracy", title: "Accuracy", detail: "Placeholder text such as N/A, names that look like test records, and certificates that are not approved." },
];

export const CLEANING_PRACTICES: { title: string; detail: string }[] = [
  { title: "Access", detail: "Cleaning only reads records in the organisation units assigned to the signed-in account. A write is kept only when that account may read or write the record." },
  { title: "Confirmation", detail: "Safe cleanups, case-number generation, and deletion of later duplicate copies each ask for confirmation before anything is written." },
  { title: "Clinical answers", detail: "Safe cleanups change spacing, blanks, NIN case, linked ids, boolean spelling, and hidden characters. Clinical answers stay as entered and are listed for a person to review." },
  { title: "Keep the earliest copy", detail: "When later records share a case number at the same facility and form, the earliest record is kept." },
  { title: "Scope of the period", detail: "Findings are only as complete as the loaded period. A very large period may stop at the most recent records, and a linked certificate outside the period is listed for review." },
  { title: "Traceability", detail: "The cleaning list can be downloaded before and after changes, so a reviewer can see what was found." },
  { title: "Identity", detail: "Name, NIN, IP number, case number, and facility together identify a death. A match on any one of them is treated as a possible duplicate for review." },
  { title: "Required identity fields", detail: "A usable record needs a case number, a name or initials, an event date, and, where the form asks for it, place of death and sex." },
  { title: "Option values", detail: "Coded answers should match the form choices. Placeholder text and unexpected spellings are listed so they can be corrected on the record." },
  { title: "Linked records", detail: "A review, its notification, and its ICD-11 certificate should share the same case number. A link should hold a real certificate id." },
  { title: "Approval", detail: "A certified record is ready for reporting when the certificate is approved. Unapproved certificates stay listed until a reviewer acts." },
  { title: "Do not invent answers", detail: "Missing clinical answers are not filled automatically. They are listed so the person who knows the case can complete them." },
];

const NAME_BY_FORM: Partial<Record<FormId, string>> = {
  mdr: "FIfoObQJvNp",
  pdr: "xpJgWYFpvht",
  cdr: "GTI7EqoQokL",
  mccod: "ZYKmQ9GPOaF",
  mdn: "HCbRydAAt1T",
  pdn: "ARHfUa6Z9qs",
};
const PLACE_BY_FORM: Partial<Record<FormId, string>> = {
  mdr: "sng0ADbyiaD",
  pdr: "LjrdbcFRI1d",
  cdr: "VdxRWEF4UPB",
  mccod: "xNCSFrgdUgi",
};
const SEX_BY_FORM: Partial<Record<FormId, string>> = {
  pdr: "ZBvxrMFv9aW",
  cdr: "Hq6GGFTlHHj",
  mccod: "e96GB4CXyd3",
};
const DATE_FIELDS = new Set([
  "c5kDr80smH8",
  "WzauwhVOwM0",
  "RpkIvgOOZJt",
  "Dq9aH0aZ2wb",
  "RbrUuKFSqkZ",
  "i8rrl8YWxLF",
  "mfR5fhnOQTA",
  "Xb6hXkvGn5S",
  "VsTOk8MFAc2",
  "NEW_mdr_review_date",
  "NEW_pdr_review_date",
  "f4iqSVSIif1",
]);
const AGE_RANGE: Record<string, [number, number]> = {
  iJqBq0kQtWO: [10, 70],
  q7e7FOXKnOf: [0, 120],
  quKRjZzkSRA: [0, 28],
  rXcIphzS2GV: [0, 120],
  rDI0uhcVLAk: [0, 23],
  rjoVXlCWLYM: [0, 59],
  n9s5bKgCCVq: [0, 11],
  bDWkcVeQLUc: [300, 6000],
  XW2CKaAiMKc: [300, 6000],
  wmNrbtFpcdy: [1, 20],
  m8jUvzBgYga: [20, 45],
  hZlRNVrmS1y: [0, 15],
};
const CASE_CODE: Record<FormId, string> = {
  mdr: "020",
  pdr: "017",
  cdr: "CDR",
  mccod: "100",
  mdn: "004",
  pdn: "019",
};
const NIN_BY_FORM: Partial<Record<FormId, string>> = {
  mdr: "CupbOInqvJI",
  pdr: "vBw7yUMmNqE",
  mccod: "MOstDqSY0gO",
  mdn: "j9euMjl5QGc",
};
const DISTRICT_BY_FORM: Partial<Record<FormId, string>> = {
  mdr: "FHmHV9mElbD",
  pdr: "t5nTEmlScSt",
  cdr: "xv0FATnFVms",
  mdn: "MwBfsz2pc0j",
  pdn: "ro2ycn9f2UP",
  mccod: "u44XP9fZweA",
};
const IP_BY_FORM: Partial<Record<FormId, string>> = {
  mdr: "BRtcz4HV7Ak",
  pdr: "H34bcwaOliX",
  mccod: "FGagV1Utrdh",
  mdn: "YNXzLwM2R6p",
  pdn: "XYcqirdNu2m",
};
const DEATH_DATE_BY_FORM: Partial<Record<FormId, string>> = {
  mdr: "WzauwhVOwM0",
  pdr: "Dq9aH0aZ2wb",
  cdr: "mfR5fhnOQTA",
  mccod: "i8rrl8YWxLF",
};
const readDate = (raw: string): { value: moment.Moment; iso: boolean } | null => {
  const iso = moment(raw, ["YYYY-MM-DD", "YYYY-MM-DDTHH:mm", "YYYY-MM-DDTHH:mm:ss", "YYYY-MM-DDTHH:mm:ss.SSS", "YYYY-MM-DD HH:mm", "YYYY-MM-DD HH:mm:ss", moment.ISO_8601], true);
  if (iso.isValid()) return { value: iso, iso: true };
  const other = moment(raw, ["DD/MM/YYYY", "D/M/YYYY", "DD-MM-YYYY", "D-M-YYYY", "DD MMM YYYY", "D MMM YYYY"], true);
  if (other.isValid()) return { value: other, iso: false };
  return null;
};
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const TEST_NAME = /\b(test|testing|dummy|sample|asdf|xxx)\b/i;
const PLACEHOLDER = /^(n\/?a|null|undefined|unknown|none|test|xxx|-|\.)$/i;
const caseFieldOf = (form: FormId) => (form === "pdn" ? "uSXwOjWCZs1" : "ZKBE8Xm9DJG");
const correctionFields = (record: CleaningRecord): string[] => {
  if (record.form !== "mdr" && record.form !== "pdr") return [caseFieldOf(record.form)];
  const values: Record<string, any> = {};
  (record.dataValues || []).forEach((entry) => {
    values[entry.dataElement] = entry.value;
    values[fromDhis2DeId(entry.dataElement)] = entry.value;
  });
  try {
    const fields = validateReviewForm(record.form, values)
      .filter((flag) => flag.type === "mustCorrect")
      .map((flag) => toDhis2DeId(flag.field));
    return fields.length ? Array.from(new Set(fields)) : [caseFieldOf(record.form)];
  } catch {
    return [caseFieldOf(record.form)];
  }
};
const duplicateFields = (record: CleaningRecord): string[] => {
  const reason = record.duplicateReason || "";
  const fields: string[] = [];
  if (/case/i.test(reason)) fields.push(caseFieldOf(record.form));
  if (/nin/i.test(reason) && NIN_BY_FORM[record.form]) fields.push(NIN_BY_FORM[record.form] as string);
  if (/ip/i.test(reason) && IP_BY_FORM[record.form]) fields.push(IP_BY_FORM[record.form] as string);
  return fields.length ? fields : [caseFieldOf(record.form)];
};

const fieldLabel = (form: FormId, dataElement: string) => {
  const index = fieldIndex(form);
  return index[dataElement]?.label || index[fromDhis2DeId(dataElement)]?.label || dataElement;
};

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

/** Safe rewritten value, or the original when no safe cleanup applies. */
export const cleanedValue = (dataElement: string, value: string): string => {
  let next = String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (CASE_FIELDS.has(dataElement) || NAME_FIELDS.has(dataElement) || IP_FIELDS.has(dataElement)) {
    next = collapse(next);
  }
  if (CASE_FIELDS.has(dataElement)) next = next.replace(/\s*\/\s*/g, "/");
  if (NIN_FIELDS.has(dataElement)) next = next.replace(/\s+/g, "").toUpperCase();
  if (dataElement === LINKED_FIELD && next.includes(":")) next = next.split(":")[0];
  if (/^(true|false)$/i.test(next) && next !== next.toLowerCase()) next = next.toLowerCase();
  return next;
};

const kindFor = (dataElement: string, from: string, to: string): CleaningKind => {
  if (CONTROL.test(from)) return "control";
  if (!to && from.trim() === "") return "blank";
  if (NIN_FIELDS.has(dataElement)) return "nin";
  if (dataElement === LINKED_FIELD) return "link";
  if (/^(true|false)$/i.test(from.trim()) && to === from.trim().toLowerCase()) return "boolean";
  return "spaces";
};

export const inspectRecord = (record: CleaningRecord): CleaningIssue[] => {
  const issues: CleaningIssue[] = [];
  const changes: CleaningChange[] = [];
  const values = record.dataValues || [];

  values.forEach((entry) => {
    const from = entry.value == null ? "" : String(entry.value);
    const to = cleanedValue(entry.dataElement, from);
    if (to === from) return;
    changes.push({ dataElement: entry.dataElement, from, to: to === "" ? null : to });
  });

  const byKind = new Map<CleaningKind, CleaningChange[]>();
  changes.forEach((change) => {
    const kind = kindFor(change.dataElement, change.from, change.to == null ? "" : change.to);
    const list = byKind.get(kind) || [];
    list.push(change);
    byKind.set(kind, list);
  });
  byKind.forEach((list, kind) => {
    issues.push({
      key: `${record.id}:${kind}`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind,
      aspect: KIND_ASPECT[kind],
      label: CLEANING_LABEL[kind],
      detail: list
        .map((change) => `${fieldLabel(record.form, change.dataElement)}: "${change.from}" → ${change.to == null ? "cleared" : `"${change.to}"`}`)
        .join("; "),
      fixable: true,
      changes: list,
      fields: list.map((change) => change.dataElement),
    });
  });

  if (!record.caseNumber.trim()) {
    issues.push({
      key: `${record.id}:missingCase`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind: "missingCase",
      aspect: KIND_ASPECT.missingCase,
      label: CLEANING_LABEL.missingCase,
      detail: "This record has no national case number.",
      fixable: true,
      changes: [],
      fields: [caseFieldOf(record.form)],
    });
  }

  if (record.duplicateReason) {
    issues.push({
      key: `${record.id}:duplicate`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind: "duplicate",
      aspect: KIND_ASPECT.duplicate,
      label: CLEANING_LABEL.duplicate,
      detail: record.duplicateReason,
      fixable: false,
      changes: [],
      fields: duplicateFields(record),
    });
  }

  if (record.flags && record.flags.length) {
    issues.push({
      key: `${record.id}:correction`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind: "correction",
      aspect: KIND_ASPECT.correction,
      label: CLEANING_LABEL.correction,
      detail: record.flags.join(" "),
      fixable: false,
      changes: [],
      fields: correctionFields(record),
    });
  }

  if (record.date && moment(record.date).isValid() && moment(record.date).isAfter(moment(), "day")) {
    issues.push({
      key: `${record.id}:futureDate`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind: "futureDate",
      aspect: KIND_ASPECT.futureDate,
      label: CLEANING_LABEL.futureDate,
      detail: `Event date ${record.date} is after today.`,
      fixable: false,
      changes: [],
      fields: [DEATH_DATE_BY_FORM[record.form] || caseFieldOf(record.form)],
    });
  }

  if (!values.length) {
    issues.push({
      key: `${record.id}:empty`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind: "empty",
      aspect: KIND_ASPECT.empty,
      label: CLEANING_LABEL.empty,
      detail: "The saved record has no answers.",
      fixable: false,
      changes: [],
      fields: [caseFieldOf(record.form)],
    });
  }

  const valueOf = (de?: string) => {
    if (!de) return "";
    const found = values.find((entry) => entry.dataElement === de);
    return found?.value == null ? "" : String(found.value).trim();
  };
  const add = (kind: CleaningKind, detail: string, fields: string[] = []) => {
    issues.push({
      key: `${record.id}:${kind}:${issues.length}`,
      recordId: record.id,
      form: record.form,
      orgUnit: record.orgUnit,
      caseNumber: record.caseNumber,
      kind,
      aspect: KIND_ASPECT[kind],
      label: CLEANING_LABEL[kind],
      detail,
      fixable: false,
      changes: [],
      fields: fields.length ? fields : [caseFieldOf(record.form)],
    });
  };

  if (values.length) {
    const nameDe = NAME_BY_FORM[record.form];
    if (nameDe && !valueOf(nameDe)) add("missingName", "The deceased name or initials are empty.", [nameDe]);
    if (!record.date) add("missingDate", "The event date is empty.", [DEATH_DATE_BY_FORM[record.form] || caseFieldOf(record.form)]);
    const placeDe = PLACE_BY_FORM[record.form];
    if (placeDe && !valueOf(placeDe)) add("missingPlace", "Place of death is empty.", [placeDe]);
    const sexDe = SEX_BY_FORM[record.form];
    if (sexDe && !valueOf(sexDe)) add("missingSex", "Sex is empty.", [sexDe]);
    const ninDe = NIN_BY_FORM[record.form];
    if (ninDe && !valueOf(ninDe)) add("missingNin", "NIN is empty.", [ninDe]);
    const districtDe = DISTRICT_BY_FORM[record.form];
    if (districtDe && !valueOf(districtDe)) add("missingDistrict", "District is empty.", [districtDe]);
    const ipDe = IP_BY_FORM[record.form];
    if (ipDe && !valueOf(ipDe)) add("missingIp", "IP number is empty.", [ipDe]);
    const deathDe = DEATH_DATE_BY_FORM[record.form];
    if (deathDe && !valueOf(deathDe)) add("missingDeathDate", "Date of death is empty.", [deathDe]);
    if (record.form === "mccod" && !valueOf("mQVAyOLbga1") && !valueOf("n2mScmFMovq") && !valueOf("sfpqAeqKeyQ")) {
      add("missingCause", "The certificate has no cause of death.", ["mQVAyOLbga1", "sfpqAeqKeyQ"]);
    }
    const nameDeNow = NAME_BY_FORM[record.form];
    if (nameDeNow && TEST_NAME.test(valueOf(nameDeNow))) {
      add("testRecord", `The name "${valueOf(nameDeNow)}" looks like a test record.`, [nameDeNow]);
    }
  }

  NIN_FIELDS.forEach((de) => {
    const raw = valueOf(de);
    if (!raw) return;
    const nin = raw.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{14}$/.test(nin)) add("invalidNin", `${fieldLabel(record.form, de)} is not 14 letters or digits.`, [de]);
  });

  values.forEach((entry) => {
    const raw = entry.value == null ? "" : String(entry.value).trim();
    if (!raw) return;
    if (PLACEHOLDER.test(raw) && (NAME_FIELDS.has(entry.dataElement) || NIN_FIELDS.has(entry.dataElement) || IP_FIELDS.has(entry.dataElement) || CASE_FIELDS.has(entry.dataElement))) {
      add("placeholder", `${fieldLabel(record.form, entry.dataElement)} is stored as "${raw}".`, [entry.dataElement]);
    }
    if (DATE_FIELDS.has(entry.dataElement)) {
      const parsed = readDate(raw);
      if (!parsed) add("invalidDate", `${fieldLabel(record.form, entry.dataElement)} cannot be read as a date.`, [entry.dataElement]);
      else {
        if (!parsed.iso) add("dateFormat", `${fieldLabel(record.form, entry.dataElement)} is stored as "${raw}".`, [entry.dataElement]);
        if (parsed.value.isAfter(moment(), "day")) add("futureDate", `${fieldLabel(record.form, entry.dataElement)} is after today.`, [entry.dataElement]);
        if (parsed.value.isBefore("1990-01-01")) add("oldDate", `${fieldLabel(record.form, entry.dataElement)} is before 1990.`, [entry.dataElement]);
      }
    }
    const range = AGE_RANGE[entry.dataElement];
    if (range) {
      const n = Number(raw);
      if (!Number.isFinite(n)) add("notNumber", `${fieldLabel(record.form, entry.dataElement)} is not a number.`, [entry.dataElement]);
      else if (n < 0) add("negative", `${fieldLabel(record.form, entry.dataElement)} is negative.`, [entry.dataElement]);
      else if (n < range[0] || n > range[1]) add("ageRange", `${fieldLabel(record.form, entry.dataElement)} is ${raw}, outside ${range[0]} to ${range[1]}.`, [entry.dataElement]);
    }
  });

  if (record.date && moment(record.date).isValid() && moment(record.date).isBefore("1990-01-01")) {
    add("oldDate", `Event date ${record.date} is before 1990.`, [DEATH_DATE_BY_FORM[record.form] || caseFieldOf(record.form)]);
  }
  if (record.date && !moment(record.date).isValid()) {
    add("invalidDate", `Event date ${record.date} cannot be read.`, [DEATH_DATE_BY_FORM[record.form] || caseFieldOf(record.form)]);
  }

  const linked = valueOf(LINKED_FIELD);
  if (linked && !/^(true|false|1|0|yes|no|linked|not linked|not_linked|unlinked)$/i.test(linked)) {
    const uid = (linked.includes(":") ? linked.split(":")[0] : linked).trim();
    if (!/^[A-Za-z][A-Za-z0-9]{10}$/.test(uid)) add("invalidLink", `The linked certificate id "${linked}" is not a valid record id.`, [caseFieldOf(record.form), "sfpqAeqKeyQ"]);
  }

  if (record.unlinkedNotification) add("unlinked", "This notification has no matching review with the same case number.", [caseFieldOf(record.form)]);
  if (record.certified === false) add("uncertified", "This review has no certified ICD-11 cause yet.", ["sfpqAeqKeyQ", "mQVAyOLbga1", caseFieldOf(record.form)]);
  if (
    (record.form === "mccod" || ((record.form === "mdr" || record.form === "pdr") && record.certified === true)) &&
    !/^approved/i.test(String(record.approval || "").trim())
  ) {
    add("unapproved", "The certificate is not approved.", ["twVlVWM3ffz", caseFieldOf(record.form)]);
  }
  if (record.overdue) add("overdue", "This child review is still a draft more than 7 days after death.", ["mfR5fhnOQTA"]);

  if (record.caseNumber && !/^[A-Za-z0-9]+\/[^/]+\/\d{4}\/\d+$/.test(record.caseNumber.trim())) {
    add("caseFormat", `Case number "${record.caseNumber}" does not follow code/facility/year/sequence.`, [caseFieldOf(record.form)]);
  } else if (record.caseNumber) {
    const parts = record.caseNumber.trim().split("/");
    if (parts[0] && parts[0].toUpperCase() !== CASE_CODE[record.form].toUpperCase()) {
      add("casePrefix", `Case number starts with ${parts[0]}, expected ${CASE_CODE[record.form]}.`, [caseFieldOf(record.form)]);
    }
    if (record.date && parts[2] && record.date.slice(0, 4) !== parts[2]) {
      add("caseYear", `Case number year ${parts[2]} does not match event year ${record.date.slice(0, 4)}.`, [caseFieldOf(record.form)]);
    }
  }

  const birth = record.form === "pdr" ? valueOf("RpkIvgOOZJt") : record.form === "mccod" ? valueOf("RbrUuKFSqkZ") : "";
  const died = valueOf(DEATH_DATE_BY_FORM[record.form]);
  const birthDate = birth ? readDate(birth) : null;
  const deathDate = died ? readDate(died) : null;
  if (birthDate && deathDate && deathDate.value.isBefore(birthDate.value, "day")) {
    add("dateOrder", "Date of death is before the date of birth.", [DEATH_DATE_BY_FORM[record.form] || caseFieldOf(record.form)]);
  }
  const admitted = valueOf("c5kDr80smH8");
  const mdrDeath = valueOf("WzauwhVOwM0");
  const admittedDate = admitted ? readDate(admitted) : null;
  const mdrDeathDate = mdrDeath ? readDate(mdrDeath) : null;
  if (admittedDate && mdrDeathDate && mdrDeathDate.value.isBefore(admittedDate.value)) {
    add("dateOrder", "Date of death is before the date of admission.", ["WzauwhVOwM0"]);
  }

  const seenFields = new Map<string, string>();
  values.forEach((entry) => {
    const raw = entry.value == null ? "" : String(entry.value);
    if (seenFields.has(entry.dataElement) && seenFields.get(entry.dataElement) !== raw) {
      add("repeatedField", `${fieldLabel(record.form, entry.dataElement)} is stored more than once with different answers.`, [entry.dataElement]);
    }
    seenFields.set(entry.dataElement, raw);
  });

  return issues;
};

const fingerprint = (record: CleaningRecord) =>
  (record.dataValues || [])
    .map((entry) => `${entry.dataElement}=${String(entry.value ?? "").trim()}`)
    .sort()
    .join("|");

export const inspectRecords = (records: CleaningRecord[]): CleaningIssue[] => {
  const issues = records.reduce<CleaningIssue[]>((all, record) => all.concat(inspectRecord(record)), []);
  const certificates = new Set(records.filter((record) => record.form === "mccod").map((record) => record.id));
  const prints = new Map<string, CleaningRecord[]>();
  records.forEach((record) => {
    if (!(record.dataValues || []).length) return;
    const key = `${record.form}|${record.orgUnit}|${fingerprint(record)}`;
    const list = prints.get(key) || [];
    list.push(record);
    prints.set(key, list);
  });
  prints.forEach((list) => {
    if (list.length < 2) return;
    list.forEach((record) => {
      issues.push({
        key: `${record.id}:exactDuplicate`,
        recordId: record.id,
        form: record.form,
        orgUnit: record.orgUnit,
        caseNumber: record.caseNumber,
        kind: "exactDuplicate",
        aspect: KIND_ASPECT.exactDuplicate,
        label: CLEANING_LABEL.exactDuplicate,
        detail: "Another record at this facility and form has the same saved answers.",
        fixable: false,
        changes: [],
        fields: [record.form === "pdn" ? "uSXwOjWCZs1" : "ZKBE8Xm9DJG"],
      });
    });
  });
  if (certificates.size) {
    records.forEach((record) => {
      if (record.form === "mccod") return;
      const linked = (record.dataValues || []).find((entry) => entry.dataElement === LINKED_FIELD);
      const raw = linked?.value == null ? "" : String(linked.value).trim();
      const uid = raw.includes(":") ? raw.split(":")[0] : raw;
      if (uid.length === 11 && !/^(true|false|1|0|yes|no)$/i.test(uid) && !certificates.has(uid)) {
        issues.push({
          key: `${record.id}:orphanLink`,
          recordId: record.id,
          form: record.form,
          orgUnit: record.orgUnit,
          caseNumber: record.caseNumber,
          kind: "orphanLink",
          aspect: KIND_ASPECT.orphanLink,
          label: CLEANING_LABEL.orphanLink,
          detail: "The linked certificate is not among the certificates loaded for this period.",
          fixable: false,
          changes: [],
          fields: [record.form === "pdn" ? "uSXwOjWCZs1" : "ZKBE8Xm9DJG"],
        });
      }
    });
  }
  return issues;
};

/** Later copies in a duplicate case-number group. The earliest record is kept. */
export const laterDuplicateCopies = (records: CleaningRecord[]): CleaningRecord[] => {
  const groups = new Map<string, CleaningRecord[]>();
  records.forEach((record) => {
    const caseNumber = record.caseNumber.trim().toLowerCase();
    if (!caseNumber) return;
    const key = `${record.form}|${record.orgUnit}|${caseNumber}`;
    const list = groups.get(key) || [];
    list.push(record);
    groups.set(key, list);
  });
  const later: CleaningRecord[] = [];
  groups.forEach((list) => {
    if (list.length < 2) return;
    const ordered = list.slice().sort((a, b) =>
      (a.date || "").localeCompare(b.date || "") ||
      (a.updatedAt || "").localeCompare(b.updatedAt || "") ||
      a.id.localeCompare(b.id)
    );
    later.push(...ordered.slice(1));
  });
  return later;
};

export const cleaningCounts = (issues: CleaningIssue[]) => {
  const counts: Record<string, number> = {};
  issues.forEach((issue) => {
    counts[issue.kind] = (counts[issue.kind] || 0) + 1;
  });
  return counts;
};

export const aspectCounts = (issues: CleaningIssue[]) => {
  const counts: Record<string, number> = {};
  issues.forEach((issue) => {
    counts[issue.aspect] = (counts[issue.aspect] || 0) + 1;
  });
  return counts;
};
