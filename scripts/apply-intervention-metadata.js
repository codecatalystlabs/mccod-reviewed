#!/usr/bin/env node
/**
 * Creates the MCH020 antibiotics and antihypertensives data elements and
 * attaches them to the maternal death review stage (YXed7PnLRco).
 *
 * Run as a DHIS2 user who can edit metadata:
 *   DHIS2_URL=https://hmis.health.go.ug DHIS2_USER=admin DHIS2_PASSWORD=... \
 *     node scripts/apply-intervention-metadata.js
 *   ... node scripts/apply-intervention-metadata.js --apply
 */
const BASE = (process.env.DHIS2_URL || "").replace(/\/+$/, "");
const APPLY = process.argv.includes("--apply");
if (!BASE) {
  console.error("Set DHIS2_URL.");
  process.exit(1);
}
const AUTH = process.env.DHIS2_TOKEN
  ? `ApiToken ${process.env.DHIS2_TOKEN}`
  : `Basic ${Buffer.from(`${process.env.DHIS2_USER}:${process.env.DHIS2_PASSWORD}`).toString("base64")}`;

const STAGE = "YXed7PnLRco";
const ELEMENTS = [
  { id: "nMdrAbxAnt1", name: "020-MDR-Antibiotics (Antenatal)", shortName: "Antibiotics antenatal" },
  { id: "nMdrAbxInt1", name: "020-MDR-Antibiotics (Intrapartum)", shortName: "Antibiotics intrapartum" },
  { id: "nMdrAbxPos1", name: "020-MDR-Antibiotics (Postpartum)", shortName: "Antibiotics postpartum" },
  { id: "nMdrAhtAnt1", name: "020-MDR-Antihypertensives (Antenatal)", shortName: "Antihypertensives antenatal" },
  { id: "nMdrAhtInt1", name: "020-MDR-Antihypertensives (Intrapartum)", shortName: "Antihypertensives intrap" },
  { id: "nMdrAhtPos1", name: "020-MDR-Antihypertensives (Postpartum)", shortName: "Antihypertensives post" },
];

const api = async (method, url, body) => {
  const res = await fetch(`${BASE}/api/${url}`, {
    method,
    headers: { Authorization: AUTH, Accept: "application/json", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, json, text };
};

(async () => {
  for (const de of ELEMENTS) {
    const existing = await api("GET", `dataElements/${de.id}.json?fields=id`);
    if (existing.status === 200) {
      console.log("exists", de.id);
      continue;
    }
    console.log(APPLY ? "create" : "would create", de.id, de.name);
    if (!APPLY) continue;
    const created = await api("POST", "dataElements", {
      id: de.id,
      name: de.name,
      shortName: de.shortName.slice(0, 50),
      aggregationType: "NONE",
      domainType: "TRACKER",
      valueType: "TRUE_ONLY",
    });
    if (created.status >= 300) console.log("create failed", de.id, created.status, created.text.slice(0, 300));
  }

  const stage = await api("GET", `programStages/${STAGE}.json?fields=id,programStageDataElements[dataElement[id],compulsory]`);
  if (stage.status !== 200) {
    console.error("Could not read the maternal stage", stage.status);
    process.exit(1);
  }
  const attached = new Set((stage.json.programStageDataElements || []).map((row) => row.dataElement.id));
  const missing = ELEMENTS.filter((de) => !attached.has(de.id));
  if (!missing.length) {
    console.log("All intervention data elements are already on the stage.");
    return;
  }
  console.log(APPLY ? "attach" : "would attach", missing.map((de) => de.id).join(", "));
  if (!APPLY) return;
  const next = {
    ...stage.json,
    programStageDataElements: [
      ...(stage.json.programStageDataElements || []),
      ...missing.map((de) => ({ dataElement: { id: de.id }, compulsory: false })),
    ],
  };
  const saved = await api("PUT", `programStages/${STAGE}`, next);
  console.log("stage update", saved.status);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
