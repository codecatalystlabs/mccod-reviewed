import { answered } from "./childReview";
import { CERTIFICATE_PLACE_OF_DEATH } from "./registry";

/**
 * The ICD-11 certified cause of death is optional on every death review form
 * (maternal, perinatal and child). People notify with what they have and fill
 * the certificate when they are ready:
 *
 *  - An empty certificate section is not saved and nothing is linked.
 *  - A started certificate is saved only when it is complete enough to stand
 *    as a certificate. Anything missing is listed for the user; the review
 *    itself still saves.
 *
 * Line a is required on every form. The perinatal certificate also needs its
 * ICD-11 code and place of death, as it always has.
 */
const CAUSES = ["sfpqAeqKeyQ", "zb7uTuBCPrN", "QGFYJK00ES7", "CnPGhOcERFF"];
const CODES = ["zD0E77W4rFs", "tuMMQsGtE69", "C8n6hBilwsX", "IeS8V8Yf40N"];
const OTHER_CONDITIONS = ["xeE5TQLvucB", "mI0UjQioE7E", "u5ebhwtAmpU", "OxJgcwH15L7", "Zrn8LD3LoKY"];

const LINE_A_CAUSE = "sfpqAeqKeyQ";
const LINE_A_CODE = "zD0E77W4rFs";

export const CERTIFICATE_FIELDS = [...CAUSES, ...CODES, ...OTHER_CONDITIONS];

/** Has anything at all been entered in the certificate section? */
export const certificateFilled = (values: Record<string, any>): boolean =>
  CERTIFICATE_FIELDS.some((de) => answered(values[de]));

/** What still has to be entered before the certificate can be saved. Empty means ready. */
export const certificateGaps = (values: Record<string, any>, perinatal: boolean, maternal = false): string[] => {
  const gaps: string[] = [];
  if (!answered(values[LINE_A_CAUSE])) {
    gaps.push("Enter the disease or condition directly leading to death (line a).");
  }
  if (perinatal && !answered(values[LINE_A_CODE])) {
    gaps.push("Select the ICD-11 code for line a.");
  }
  const placeFromReview = maternal && answered(values.NEW_mdr_death_place_type);
  if ((perinatal || maternal) && !answered(values[CERTIFICATE_PLACE_OF_DEATH]) && !placeFromReview) {
    gaps.push("Enter the place of death under ICD-11 certificate details.");
  }
  return gaps;
};

/**
 * Maternal reviews capture age in years, not date of birth. For the linked
 * certificate, estimate date of birth as Jan 1 of (currentYear - age).
 */
export const estimatedBirthDateFromAge = (
  age: unknown,
  currentYear: number = new Date().getFullYear()
): string | undefined => {
  if (age === undefined || age === null || String(age).trim() === "") return undefined;
  const years = Math.floor(Number(age));
  if (!Number.isFinite(years) || years < 0) return undefined;
  const birthYear = currentYear - years;
  if (birthYear < 1900 || birthYear > currentYear) return undefined;
  return `${birthYear}-01-01`;
};

