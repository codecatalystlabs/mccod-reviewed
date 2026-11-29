import React from "react";
import { Modal } from "antd";

/**
 * Turns a failed DHIS2 Tracker import into a message a clinician can act on.
 *
 * DHIS2 answers a rejected import with HTTP 409 and a report such as
 *   [E1305] DataElement `ZYKmQ9GPOaF` is not part of ProgramStage `CGz50G2MY16`.
 * The data engine hides that body behind "An unknown error occurred - Conflict (409)",
 * so people only ever saw a vague failure. Everything below recovers the report,
 * swaps UIDs for names, explains the common rules in plain words, and always
 * keeps DHIS2's own wording so the exact error is never lost.
 */

export interface TrackerIssue {
  code?: string;
  message: string;
  trackerType?: string;
  uid?: string;
}

export interface ExplainContext {
  /** Data values that were being sent; used to find which field a bad value came from. */
  dataValues?: { dataElement: string; value: any }[];
  /** Human label for a data element UID (question text). */
  label?: (dataElement: string) => string | undefined;
  /** Reads a DHIS2 URL, used to look up names for UIDs found in the message. */
  read?: (url: string) => Promise<any>;
}

const UID = "[A-Za-z][A-Za-z0-9]{10}";

/** DHIS2 resource named in a message  ->  API collection that can resolve its name. */
const COLLECTION: Record<string, string> = {
  DataElement: "dataElements",
  OptionSet: "optionSets",
  Option: "options",
  ProgramStage: "programStages",
  Program: "programs",
  OrganisationUnit: "organisationUnits",
  CategoryOption: "categoryOptions",
  CategoryOptionCombo: "categoryOptionCombos",
  CategoryCombo: "categoryCombos",
  UserGroup: "userGroups",
  TrackedEntityType: "trackedEntityTypes",
};

const VALUE_TYPES: Record<string, string> = {
  INTEGER_ZERO_OR_POSITIVE: "whole number (0 or more)",
  INTEGER_POSITIVE: "whole number above 0",
  INTEGER_NEGATIVE: "negative whole number",
  INTEGER: "whole number",
  NUMBER: "number",
  UNIT_INTERVAL: "number between 0 and 1",
  PERCENTAGE: "percentage",
  DATE: "date (YYYY-MM-DD)",
  DATETIME: "date and time",
  TIME: "time (HH:mm)",
  BOOLEAN: "Yes or No answer",
  TRUE_ONLY: "tick box",
  PHONE_NUMBER: "phone number",
  EMAIL: "email address",
  LETTER: "single letter",
  TEXT: "text",
  LONG_TEXT: "text",
};

const isRecord = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === "object";

/** Pull every error report out of whatever shape the failure arrived in. */
export function extractIssues(error: unknown): TrackerIssue[] {
  const found: TrackerIssue[] = [];
  const seen = new Set<unknown>();

  const visit = (node: unknown, depth: number) => {
    if (!isRecord(node) || seen.has(node) || depth > 5) return;
    seen.add(node);
    const reports = node.validationReport?.errorReports;
    if (Array.isArray(reports)) {
      reports.forEach((report: any) =>
        found.push({
          code: report.errorCode,
          message: String(report.message ?? ""),
          trackerType: report.trackerType,
          uid: report.uid,
        })
      );
    }
    // Older / async shapes.
    if (Array.isArray(node.conflicts)) {
      node.conflicts.forEach((c: any) =>
        found.push({ message: [c.object, c.value].filter(Boolean).join(": ") })
      );
    }
    if (Array.isArray(node.importSummaries)) node.importSummaries.forEach((s: unknown) => visit(s, depth + 1));
    ["details", "response", "report", "data", "body"].forEach((key) => visit(node[key], depth + 1));
  };

  visit(error, 0);
  return found.filter((issue) => issue.message);
}

/** First useful sentence from a non-report failure (network, permission, server). */
function plainFailure(error: unknown): string {
  const status = isRecord(error)
    ? (error as any).details?.httpStatusCode ?? (error as any).httpStatusCode
    : undefined;
  const serverMessage = isRecord(error) && isRecord((error as any).details)
    ? (error as any).details.message
    : undefined;
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";

  if (status === 401 || /^Unauthorized$/i.test(raw)) {
    return "Your DHIS2 session has expired. Sign in again, then save once more. Your answers on this page are still here.";
  }
  if (status === 403 || /^Forbidden$/i.test(raw)) {
    return "Your DHIS2 account is not allowed to save this. " +
      (serverMessage ? `DHIS2 said: ${serverMessage}` : "Ask a DHIS2 administrator to give you data-entry access to this program and facility.");
  }
  if (status >= 500) {
    return `The DHIS2 server had a problem (error ${status}). Wait a moment and try again; if it keeps happening, tell your administrator.` +
      (serverMessage ? ` DHIS2 said: ${serverMessage}` : "");
  }
  if (/network error|failed to fetch|NetworkError|load failed/i.test(raw) ||
    (isRecord(error) && (error as any).type === "network")) {
    return "Could not reach DHIS2. Check your internet connection and try again.";
  }
  if (serverMessage) return String(serverMessage);
  if (/^An unknown error occurred - Conflict \(409\)$/i.test(raw)) {
    return "DHIS2 rejected the record but did not say why. Check the values you entered and try again.";
  }
  return raw || "DHIS2 rejected the record.";
}

/** Names for the UIDs that appear in the issues, fetched once each. */
async function lookupNames(issues: TrackerIssue[], context: ExplainContext) {
  const names: Record<string, string> = {};
  const pairs = new Map<string, string>();
  const pattern = new RegExp(`\\b([A-Z][A-Za-z]+):?\\s+\`(${UID})\``, "g");
  issues.forEach((issue) => {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(issue.message))) {
      if (COLLECTION[match[1]]) pairs.set(match[2], match[1]);
    }
    pattern.lastIndex = 0;
  });
  await Promise.all(
    Array.from(pairs).map(async ([uid, type]) => {
      if (type === "DataElement" && context.label?.(uid)) {
        names[uid] = context.label(uid) as string;
        return;
      }
      if (!context.read) return;
      try {
        const res = await context.read(`/api/${COLLECTION[type]}/${uid}.json?fields=displayName`);
        if (res?.displayName) names[uid] = String(res.displayName);
      } catch {
        // The UID stays as-is when it cannot be looked up (for example no read access).
      }
    })
  );
  return names;
}

const clean = (text: string) => text.replace(/\s+/g, " ").replace(/\.\s*\.$/, ".").trim();

/** Substitute UIDs written like `Type `uid`` with the object's name. */
function nameUids(message: string, names: Record<string, string>) {
  return message.replace(new RegExp(`\`(${UID})\``, "g"), (whole, uid) =>
    names[uid] ? `“${names[uid]}”` : whole
  );
}

/** Which of the submitted fields carried this value (matches on the bad value DHIS2 quotes). */
function questionForValue(value: string, context: ExplainContext): string | undefined {
  const hits = (context.dataValues || []).filter((entry) => String(entry.value) === value);
  if (hits.length !== 1) return undefined;
  return context.label?.(hits[0].dataElement);
}

/** Plain-language sentence for the rules people actually hit; undefined means "use DHIS2's text". */
function friendly(issue: TrackerIssue, names: Record<string, string>, context: ExplainContext): string | undefined {
  const message = issue.message;
  const name = (uid: string) => (names[uid] ? `“${names[uid]}”` : undefined);

  switch (issue.code) {
    case "E1302": {
      // DHIS2 puts the value type where the data element should be, so find the field by its value.
      const wrong = message.match(/Value type is (\w+) but the value `([\s\S]*?)` is not/);
      if (wrong) {
        const question = questionForValue(wrong[2], context);
        const kind = VALUE_TYPES[wrong[1]] || wrong[1].toLowerCase();
        return `${question ? `“${question}”` : "One of the answers"} has the value “${wrong[2]}”, which is not a valid ${kind}. Correct it and save again.`;
      }
      return undefined;
    }
    case "E1125": {
      const option = message.match(/Value `([\s\S]*?)` is not a valid option code in OptionSet `(\w+)`/);
      if (option) {
        const question = questionForValue(option[1], context);
        return `${question ? `“${question}”` : "One of the answers"} is “${option[1]}”, which is not one of the choices allowed${names[option[2]] ? ` in the list ${name(option[2])}` : ""}. Pick one of the listed choices.`;
      }
      return undefined;
    }
    case "E1099": {
      const target = message.match(/CategoryOption: `(\w+)`/);
      return `You do not have permission to capture data for the nationality ${target ? name(target[1]) || "you selected" : "you selected"}. ` +
        "Choose a different nationality, or ask a DHIS2 administrator to give your user group data-capture access to that nationality.";
    }
    case "E1305": {
      const m = message.match(/DataElement `(\w+)` is not part of ProgramStage `(\w+)`/);
      if (m) {
        const field = name(m[1]) || `the data element ${m[1]}`;
        return `${field} is not set up on ${name(m[2]) || "this form"} in DHIS2, so it cannot be saved. Ask a DHIS2 administrator to add it to the program stage.`;
      }
      return undefined;
    }
    case "E1055":
      return "A nationality must be selected before saving, because this program records data by nationality.";
    case "E1029": {
      const m = message.match(/OrganisationUnit: `(\w+)` and Program: `(\w+)`/);
      if (m) {
        return `${name(m[1]) || "This facility"} is not assigned to ${name(m[2]) || "this program"} in DHIS2. Choose a facility that is, or ask an administrator to assign it.`;
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/** One readable line per DHIS2 issue, exact DHIS2 text kept in brackets. */
export async function describeTrackerFailure(error: unknown, context: ExplainContext = {}): Promise<string[]> {
  const issues = extractIssues(error);
  if (!issues.length) return [plainFailure(error)];

  const names = await lookupNames(issues, context);
  const seen = new Set<string>();
  const lines: string[] = [];
  issues.forEach((issue) => {
    const exact = clean(issue.message);
    const text = friendly(issue, names, context) || clean(nameUids(issue.message, names));
    const tag = issue.code ? `DHIS2 ${issue.code}` : "DHIS2";
    const line = text === exact
      ? (issue.code ? `${text} (${tag})` : text)
      : `${text} (${tag}: ${exact})`;
    if (!seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  });
  return lines;
}

/** Error carrying a ready-to-show message, so callers that catch it can display `message` as-is. */
export class TrackerSaveError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(issues.join("\n"));
    this.name = "TrackerSaveError";
    this.issues = issues;
  }
}

/** Throws a TrackerSaveError (readable) for any failed tracker import; returns when it succeeded. */
export async function assertTrackerImport(
  run: () => Promise<any>,
  context: ExplainContext = {}
): Promise<void> {
  let outcome: any;
  try {
    outcome = await run();
  } catch (error) {
    throw new TrackerSaveError(await describeTrackerFailure(error, context));
  }
  const report = outcome?.response ?? outcome;
  if (report?.status === "ERROR") {
    throw new TrackerSaveError(await describeTrackerFailure(report, context));
  }
}

type Reasons = unknown;

/** One plain line per reason, whatever shape the failure arrived in. */
export function reasonLines(reasons: Reasons): string[] {
  if (Array.isArray(reasons)) return reasons.flatMap((reason) => reasonLines(reason));
  if (reasons instanceof TrackerSaveError) return reasons.issues;
  if (reasons instanceof Error) return [reasons.message || "The record could not be saved."];
  if (typeof reasons === "string" && reasons.trim()) return [reasons.trim()];
  return ["The record could not be saved."];
}

/**
 * Tell the user, in a modal they have to acknowledge, why a save did not go through.
 * `saved: true` is for a record that DID save but a follow-on step (the certificate) did not.
 */
export function showSaveFailure(title: string, reasons: Reasons, options: { saved?: boolean } = {}) {
  const lines = Array.from(new Set(reasonLines(reasons)));
  const intro = options.saved
    ? "Your record was saved. Only the part below was not:"
    : lines.length > 1
      ? "Nothing was saved. Correct these, then save again:"
      : "Nothing was saved. Correct this, then save again:";
  const content = React.createElement(
    "div",
    { style: { maxHeight: 360, overflowY: "auto" } },
    React.createElement("p", { style: { marginBottom: 8 } }, intro),
    React.createElement(
      "ul",
      { style: { paddingLeft: 18, margin: 0 } },
      lines.map((line) => React.createElement("li", { key: line, style: { marginBottom: 6 } }, line))
    )
  );
  const config = { title, content, okText: "OK", width: 560 };
  return options.saved ? Modal.warning(config) : Modal.error(config);
}

/** Show a failed tracker import: the exact reasons, in a modal. */
export function notifyTrackerFailure(title: string, error: unknown) {
  showSaveFailure(title, error);
}