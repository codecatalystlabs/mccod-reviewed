import { assertTrackerImport, describeTrackerFailure, extractIssues, TrackerSaveError } from "./trackerErrors";

const conflict = (errorCode: string, message: string) => {
  const error: any = new Error("An unknown error occurred - Conflict (409)");
  error.type = "unknown";
  error.details = {
    status: "ERROR",
    validationReport: { errorReports: [{ errorCode, message, trackerType: "EVENT", uid: "evt" }] },
  };
  return error;
};

const names: Record<string, string> = {
  VJU0bY182ND: "3. Foreigner",
  CGz50G2MY16: "HMIS MCH 017 - Perinatal Death Review Form",
  ZYKmQ9GPOaF: "Name of the deceased",
  HjkGOlFiGij: "HMIS MCH 017 - Perinatal Death Review Form",
  akV6429SUqu: "MOH - Uganda",
};
const read = async (url: string) => {
  const uid = url.match(/\/([A-Za-z0-9]{11})\.json/)?.[1] as string;
  if (!names[uid]) throw new Error("not found");
  return { displayName: names[uid] };
};

describe("describeTrackerFailure", () => {
  it("finds the report hidden behind the generic 409", () => {
    expect(extractIssues(conflict("E1305", "x"))).toEqual([
      { code: "E1305", message: "x", trackerType: "EVENT", uid: "evt" },
    ]);
  });

  it("names the field that holds a wrong number", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E1302", "DataElement `INTEGER_ZERO_OR_POSITIVE` is not valid: `Value type is INTEGER_ZERO_OR_POSITIVE but the value `abc` is not.`."),
      {
        dataValues: [{ dataElement: "hTYVRRvhYEt", value: "abc" }, { dataElement: "a", value: "1" }],
        label: (de) => (de === "hTYVRRvhYEt" ? "Age" : undefined),
      }
    );
    expect(line).toContain("“Age” has the value “abc”");
    expect(line).toContain("whole number (0 or more)");
    expect(line).toContain("DHIS2 E1302:");
  });

  it("explains a refused option and keeps DHIS2's wording", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E1125", "Value `Triplet` is not a valid option code in OptionSet `DhYYt6b018q`."),
      { dataValues: [{ dataElement: "CY6W9fagQ0e", value: "Triplet" }], label: () => "Type of pregnancy" }
    );
    expect(line).toContain("“Type of pregnancy” is “Triplet”");
    expect(line).toContain("Value `Triplet` is not a valid option code in OptionSet `DhYYt6b018q`.");
  });

  it("explains a nationality the user may not capture", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E1099", "User: `JNAunXZaxoi` has no write access to CategoryOption: `VJU0bY182ND`."),
      { read }
    );
    expect(line).toContain("“3. Foreigner”");
    expect(line).toContain("administrator");
  });

  it("names the data element and stage that do not match", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E1305", "DataElement `ZYKmQ9GPOaF` is not part of ProgramStage `CGz50G2MY16`."),
      { read }
    );
    expect(line).toContain("“Name of the deceased” is not set up on “HMIS MCH 017 - Perinatal Death Review Form”");
  });

  it("names the facility and program that do not match", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E1029", "Event OrganisationUnit: `akV6429SUqu` and Program: `HjkGOlFiGij`, do not match."),
      { read }
    );
    expect(line).toContain("“MOH - Uganda” is not assigned to");
  });

  it("falls back to DHIS2's own text with names filled in for unknown rules", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E9999", "Something odd about OrganisationUnit `akV6429SUqu`."),
      { read }
    );
    expect(line).toBe("Something odd about OrganisationUnit “MOH - Uganda”. (DHIS2 E9999: Something odd about OrganisationUnit `akV6429SUqu`.)");
  });

  it("still works when names cannot be looked up", async () => {
    const [line] = await describeTrackerFailure(
      conflict("E1029", "Event OrganisationUnit: `akV6429SUqu` and Program: `HjkGOlFiGij`, do not match."),
      { read: async () => { throw new Error("403"); } }
    );
    expect(line).toContain("This facility is not assigned to this program");
  });

  it("reports several problems, one line each", async () => {
    const error: any = new Error("An unknown error occurred - Conflict (409)");
    error.details = { validationReport: { errorReports: [
      { errorCode: "E1055", message: "Default AttributeOptionCombo is not allowed as Program has non-default CategoryCombo." },
      { errorCode: "E1305", message: "DataElement `ZYKmQ9GPOaF` is not part of ProgramStage `CGz50G2MY16`." },
    ] } };
    expect(await describeTrackerFailure(error, { read })).toHaveLength(2);
  });

  it("explains non-report failures plainly", async () => {
    const expired: any = new Error("Unauthorized");
    expired.details = { httpStatusCode: 401 };
    expect((await describeTrackerFailure(expired))[0]).toMatch(/session has expired/);
    const server: any = new Error("An unknown error occurred - Internal Server Error (500)");
    server.details = { httpStatusCode: 500 };
    expect((await describeTrackerFailure(server))[0]).toMatch(/server had a problem/);
    expect((await describeTrackerFailure(new Error("Failed to fetch")))[0]).toMatch(/Could not reach DHIS2/);
    expect((await describeTrackerFailure(new Error("An unknown error occurred - Conflict (409)")))[0]).toMatch(/did not say why/);
  });
});

describe("assertTrackerImport", () => {
  it("passes a successful import", async () => {
    await expect(assertTrackerImport(async () => ({ status: "OK" }))).resolves.toBeUndefined();
  });

  it("throws readable text for an error report returned without an HTTP error", async () => {
    const outcome = { response: { status: "ERROR", validationReport: { errorReports: [
      { errorCode: "E1055", message: "Default AttributeOptionCombo is not allowed as Program has non-default CategoryCombo." },
    ] } } };
    await expect(assertTrackerImport(async () => outcome)).rejects.toThrow(/nationality must be selected/);
  });

  it("throws a TrackerSaveError for a rejected request", async () => {
    await expect(
      assertTrackerImport(async () => { throw conflict("E1055", "Default AttributeOptionCombo is not allowed as Program has non-default CategoryCombo."); })
    ).rejects.toBeInstanceOf(TrackerSaveError);
  });
});

describe("showSaveFailure", () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Modal } = require("antd");

  it("opens an error modal listing every reason once", () => {
    const spy = jest.spyOn(Modal, "error").mockImplementation(() => ({} as any));
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { showSaveFailure } = require("./trackerErrors");
    showSaveFailure("Failed to save Perinatal Death Review", ["Age is too high.", "Age is too high.", "Add a district."]);
    const config = spy.mock.calls[0][0] as any;
    expect(config.title).toBe("Failed to save Perinatal Death Review");
    const list = config.content.props.children[1];
    expect(list.props.children.map((li: any) => li.props.children)).toEqual(["Age is too high.", "Add a district."]);
    spy.mockRestore();
  });

  it("uses a warning, not an error, when the record itself was saved", () => {
    const warning = jest.spyOn(Modal, "warning").mockImplementation(() => ({} as any));
    const error = jest.spyOn(Modal, "error").mockImplementation(() => ({} as any));
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { showSaveFailure } = require("./trackerErrors");
    showSaveFailure("The certificate was not saved", "Add a place of death.", { saved: true });
    expect(warning).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    warning.mockRestore();
    error.mockRestore();
  });
});
