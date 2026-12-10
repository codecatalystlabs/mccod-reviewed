export interface AccessUnit {
  id: string;
  path?: string;
}

/** True when the organisation unit is one of the assigned units or sits under one of them. */
export const orgUnitInScope = (orgUnitId: string, path: string, units: AccessUnit[]): boolean => {
  if (!orgUnitId || !units.length) return false;
  const parts = String(path || "")
    .split("/")
    .filter(Boolean);
  return units.some((unit) => unit.id === orgUnitId || parts.includes(unit.id));
};

/** Program metadata allows reading or writing its data. Missing access flags are treated as allowed. */
export const programAllowsReadOrWrite = (access?: {
  read?: boolean;
  write?: boolean;
  data?: { read?: boolean; write?: boolean };
} | null): boolean => {
  if (!access) return true;
  const canRead = access.read !== false && access.data?.read !== false;
  const canWrite = access.write !== false && access.data?.write !== false;
  return canRead || canWrite;
};

/**
 * A case number may be assigned only when the user can read or write the record:
 * the record's facility is in their capture or view scope, and the program allows reading or writing.
 */
export const canAssignCaseNumber = (opts: {
  unrestricted: boolean;
  orgUnitId: string;
  orgUnitPath: string;
  captureUnits: AccessUnit[];
  viewUnits: AccessUnit[];
  programAccess?: { read?: boolean; write?: boolean; data?: { read?: boolean; write?: boolean } } | null;
}): boolean => {
  if (opts.unrestricted) return true;
  if (!programAllowsReadOrWrite(opts.programAccess)) return false;
  const readable = orgUnitInScope(opts.orgUnitId, opts.orgUnitPath, opts.viewUnits);
  const writable = orgUnitInScope(opts.orgUnitId, opts.orgUnitPath, opts.captureUnits);
  return readable || writable;
};
