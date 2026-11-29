#!/usr/bin/env node
/**
 * Lets people capture data for the nationality "3. Foreigner".
 *
 * Saving a record with that nationality fails because the category option
 *   - is shared "rw------" (no data access) while "1. National" and "2. Refugee"
 *     are "rwrw----", which DHIS2 reports as E1099 "no write access to CategoryOption", and
 *   - ended on 2000-06-29, so any event dated today would be rejected next.
 *
 * This copies the National / Refugee data sharing onto Foreigner and removes the
 * end date. Run it as a DHIS2 SUPERUSER (the integration account cannot edit metadata).
 *
 *   $env:DHIS2_URL="https://hmis.health.go.ug"; $env:DHIS2_USER="admin"; $env:DHIS2_PASSWORD="..."
 *   node scripts/fix-foreigner-nationality.js            # shows what would change
 *   node scripts/fix-foreigner-nationality.js --apply    # makes the change
 *
 * A personal access token also works: DHIS2_TOKEN=d2pat_...
 * Safe to run twice.
 */
const BASE = (process.env.DHIS2_URL || "").replace(/\/+$/, "");
const APPLY = process.argv.includes("--apply");
if (!BASE) {
  console.error("Set DHIS2_URL (for example https://hmis.health.go.ug).");
  process.exit(1);
}
const AUTH = process.env.DHIS2_TOKEN
  ? `ApiToken ${process.env.DHIS2_TOKEN}`
  : `Basic ${Buffer.from(`${process.env.DHIS2_USER}:${process.env.DHIS2_PASSWORD}`).toString("base64")}`;

const FOREIGNER = "VJU0bY182ND";
const REFERENCE = "l4UMmqvSBe5"; // 1. National: the sharing to copy
const FIELDS = "id,name,endDate,sharing";

async function call(path, options = {}) {
  const res = await fetch(`${BASE}/api/${path}`, {
    ...options,
    headers: { Authorization: AUTH, Accept: "application/json", ...(options.headers || {}) },
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  if (!res.ok) throw new Error(`${options.method || "GET"} ${path} -> ${res.status} ${typeof body === "string" ? body : JSON.stringify(body)}`);
  return body;
}

(async () => {
  const reference = await call(`categoryOptions/${REFERENCE}.json?fields=${FIELDS}`);
  const option = await call(`categoryOptions/${FOREIGNER}.json?fields=${FIELDS}`);
  const wanted = reference.sharing.public;

  const patch = [];
  if (option.sharing.public !== wanted) patch.push({ op: "replace", path: "/sharing/public", value: wanted });
  if (option.endDate) patch.push({ op: "remove", path: "/endDate" });

  console.log(`${option.name}: sharing "${option.sharing.public}", end date ${option.endDate || "none"}`);
  if (!patch.length) {
    console.log("Nothing to change. Foreigner already matches National.");
    return;
  }
  patch.forEach((p) => console.log(`  will ${p.op} ${p.path}${p.value ? ` -> "${p.value}"` : ""}`));
  if (!APPLY) {
    console.log("Run again with --apply to make these changes.");
    return;
  }

  await call(`categoryOptions/${FOREIGNER}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json-patch+json" },
    body: JSON.stringify(patch),
  });
  const after = await call(`categoryOptions/${FOREIGNER}.json?fields=${FIELDS}`);
  console.log(`Done. ${after.name}: sharing "${after.sharing.public}", end date ${after.endDate || "none"}`);
})().catch((error) => {
  console.error(String(error.message || error));
  process.exit(1);
});
