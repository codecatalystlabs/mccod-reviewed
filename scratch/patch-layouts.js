const fs = require("fs");
const layouts = JSON.parse(fs.readFileSync("src/forms/layouts.json", "utf8"));

const pdrSection = layouts.pdr.find((s) =>
  s.groups.some((g) => g.label && g.label.startsWith("3.7.4"))
);
if (!pdrSection) throw new Error("3.7.4 group not found");

const resus = pdrSection.groups.find((g) => g.label && g.label.startsWith("3.7.4 What was done"));
const meds = pdrSection.groups.find((g) => g.label && g.label.startsWith("3.7.4.2"));
if (!resus || !meds) throw new Error("resuscitation groups missing");

resus.label = "3.7.4 What was done (tick all applicable)";
resus.fields = [
  { de: "x7fsCQzTP4G", label: "Suction" },
  { de: "mkQMb4ANZ1C", label: "Stimulation" },
  { de: "HeOmzW0Bj8f", label: "Bag and mask" },
];

meds.label = "Additional interventions given (tick all applicable)";
meds.fields = [
  { de: "IELb95GgJhj", label: "Oxygen" },
  { de: "NEW_pdr_med_oxygen_cpap", label: "CPAP" },
  { de: "NEW_pdr_med_adrenaline", label: "Adrenaline" },
  { de: "NEW_pdr_med_surfactant", label: "Surfactant" },
  { de: "NEW_pdr_med_iv_fluids", label: "IV fluids" },
  { de: "NEW_pdr_med_caffeine_citrate", label: "Caffeine citrate" },
  { de: "NEW_pdr_med_blood_transfusion", label: "Blood transfusion" },
  { de: "YPDveEOR7Cz", label: "Endotracheal intubation and positive pressure ventilation" },
  { de: "yCUx2f9ed7R", label: "CPR" },
  { de: "NEW_pdr_med_other", label: "Others, specify" },
];

for (const section of layouts.pdr) {
  for (const group of section.groups) {
    for (const field of group.fields) {
      if (field.de === "quKRjZzkSRA") field.label = "Age of the baby (Days)";
      if (field.de === "rDI0uhcVLAk") {
        field.min = 0;
        field.max = 23;
      }
      if (field.de === "rjoVXlCWLYM") {
        field.min = 0;
        field.max = 59;
      }
    }
  }
}

const interventions = layouts.mdr.find((s) => s.title === "SECTION 6: INTERVENTIONS");
if (!interventions) throw new Error("interventions section missing");
const byLabel = new Map(interventions.groups[0].fields.map((f) => [f.label, f]));
const pick = (label) => {
  const field = byLabel.get(label);
  if (!field) throw new Error("missing intervention " + label);
  return { de: field.de, label: field.label.replace(/ \((Early Pregnancy|Antenatal|Intrapartum|Postpartum|Early Preganancy)\)$/, "") };
};

const early = interventions.groups[0].fields
  .filter((f) => /Early Preg/i.test(f.label))
  .map((f) => ({ de: f.de, label: f.label }));

const stageField = (name, stage) => pick(`${name} (${stage})`);

interventions.groups = [
  { label: "Early pregnancy", fields: early },
  {
    label: "Antenatal",
    fields: [
      { de: "NEW_mdr_antibiotics_antenatal", label: "Antibiotics" },
      { de: "NEW_mdr_antihypertensives_antenatal", label: "Antihypertensives" },
      stageField("IV Fluids", "Antenatal"),
      stageField("Transfusion", "Antenatal"),
      stageField("Anticonvulsants", "Antenatal"),
      stageField("Other specify", "Antenatal"),
    ],
  },
  {
    label: "Intrapartum",
    fields: [
      { de: "NEW_mdr_antibiotics_intrapartum", label: "Antibiotics" },
      { de: "NEW_mdr_antihypertensives_intrapartum", label: "Antihypertensives" },
      stageField("IV Fluids", "Intrapartum"),
      stageField("Transfusion", "Intrapartum"),
      stageField("Anticonvulsants", "Intrapartum"),
      stageField("Anaesthesia", "Intrapartum"),
      stageField("Uterotonics", "Intrapartum"),
      stageField("Manual removal of placenta", "Intrapartum"),
      stageField("Caesarean Section", "Intrapartum"),
      stageField("Laparotomy", "Intrapartum"),
      stageField("Hysterectomy", "Intrapartum"),
      stageField("Instrumental Delivery", "Intrapartum"),
      stageField("Repair of uterus", "Intrapartum"),
      stageField("Perineal repair", "Intrapartum"),
      stageField("Other specify", "Intrapartum"),
    ],
  },
  {
    label: "Postpartum",
    fields: [
      { de: "NEW_mdr_antibiotics_postpartum", label: "Antibiotics" },
      { de: "NEW_mdr_antihypertensives_postpartum", label: "Antihypertensives" },
      stageField("Evacuation", "Postpartum"),
      stageField("IV Fluids", "Postpartum"),
      stageField("Transfusion", "Postpartum"),
      stageField("Anticonvulsants", "Postpartum"),
      stageField("Anaesthesia", "Postpartum"),
      stageField("Uterotonics", "Postpartum"),
      stageField("Manual removal of placenta", "Postpartum"),
      stageField("Laparotomy", "Postpartum"),
      stageField("Hysterectomy", "Postpartum"),
      stageField("Repair of uterus", "Postpartum"),
      stageField("Perineal repair", "Postpartum"),
      stageField("Other specify", "Postpartum"),
    ],
  },
];

const certIndex = layouts.mdr.findIndex((s) => s.title === "SECTION 8b: CERTIFIED CAUSE OF DEATH");
if (certIndex < 0) throw new Error("8b missing");
if (!layouts.mdr.some((s) => s.title === "ICD-11 certificate details")) {
  layouts.mdr.splice(certIndex, 0, {
    title: "ICD-11 certificate details",
    groups: [{
      label: null,
      fields: [
        { de: "ZYKmQ9GPOaF", label: "Full name of the deceased", hint: "Filled with the mother's initials at first. Type the full name." },
        { de: "q7e7FOXKnOf", label: "Age at death (completed years)", hint: "Filled from the age entered for the mother." },
        {
          de: "xNCSFrgdUgi",
          label: "Place of death",
          hint: "Filled from 3.1 Where did the death occur? Required to save the ICD-11 certificate.",
          required: true,
          options: [
            { code: "HealthFacility", name: "Health Facility" },
            { code: "Home", name: "Home" },
            { code: "In_transit_from_Home", name: "In transit from Home" },
            { code: "During_Referral", name: "During Referral" },
          ],
        },
        {
          de: "twVlVWM3ffz",
          label: "Certificate approval",
          options: [
            { code: "Not Approved", name: "Not Approved" },
            { code: "Approved", name: "Approved" },
          ],
        },
      ],
    }],
  });
}

fs.writeFileSync("src/forms/layouts.json", JSON.stringify(layouts, null, 1) + "\n");
console.log("layouts updated");
