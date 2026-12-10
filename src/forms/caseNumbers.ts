/** True when a saved record has no national case number yet. */
export const missingCaseNumber = (value: unknown): boolean =>
  !String(value ?? "").trim();

export const caseNumberPrefixFor = (caseCode: string, facility: string, year: string): string =>
  `${caseCode}/${facility}/${year}/`;

export const formatCaseNumber = (prefix: string, sequence: number): string =>
  prefix + String(sequence).padStart(5, "0");

/** Highest numeric suffix already used with this prefix, or 0 when none exist. */
export const highestCaseSequence = (values: string[], prefix: string): number => {
  let max = 0;
  for (const value of values) {
    if (!value || value.indexOf(prefix) !== 0) continue;
    const n = parseInt(value.slice(prefix.length), 10);
    if (!isNaN(n) && n > max) max = n;
  }
  return max;
};
