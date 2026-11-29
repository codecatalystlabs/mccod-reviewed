import React from "react";
import { render } from "@testing-library/react";
import { Form } from "antd";
import { StoreContext } from "../Context";

jest.mock("@whoicd/icd11ect", () => ({
  Handler: { configure: jest.fn(), bind: jest.fn(), clear: jest.fn() },
}));
jest.mock("../Store", () => ({ store: {} }));

// eslint-disable-next-line import/first
import { MccodTableSection } from "./MccodTableSection";

// The installed type definitions predate fireEvent's export, but the library has it.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fireEvent } = require("@testing-library/react");

const ICD = { icd: true } as any;
const fields = [
  { de: "sfpqAeqKeyQ", label: "Cause a", ...ICD, codeField: "zD0E77W4rFs", uriField: "k9xdBQzYMXo", next: "Ylht9kCLSRW" },
  { de: "Ylht9kCLSRW", label: "Type a" },
  { de: "WkXxkKEJLsg", label: "Time a" },
  { de: "zb7uTuBCPrN", label: "Cause b", ...ICD, codeField: "tuMMQsGtE69" },
  { de: "myydnkmLfhp", label: "Type b" },
  { de: "fleGy9CvHYh", label: "Time b" },
  { de: "QGFYJK00ES7", label: "Cause c", ...ICD, codeField: "C8n6hBilwsX" },
  { de: "aC64sB86ThG", label: "Type c" },
  { de: "hO8No9fHVd2", label: "Time c" },
  { de: "CnPGhOcERFF", label: "Cause d", ...ICD, codeField: "IeS8V8Yf40N" },
  { de: "cmZrrHfTxW3", label: "Type d" },
  { de: "eCVDO6lt4go", label: "Time d" },
];

const storeStub: any = {
  viewMode: false,
  ICDLang: "en",
  enableValue: jest.fn(),
  disableValue: jest.fn(),
  causeOfDeathAltSearch: jest.fn(),
};

let formRef: any;
const Harness = () => {
  const [form] = Form.useForm();
  formRef = form;
  return (
    <StoreContext.Provider value={storeStub}>
      <Form form={form}>
        <MccodTableSection fields={fields} form={form} locked={false} skipLogic={{}} dorisReport="" />
      </Form>
    </StoreContext.Provider>
  );
};

describe("certified cause-of-death table", () => {
  beforeAll(() => {
    // antd needs matchMedia in jsdom
    (window as any).matchMedia = (window as any).matchMedia || (() => ({
      matches: false, addListener: () => {}, removeListener: () => {},
    }));
  });

  it("labels lines c and d like line b", () => {
    const { getByText } = render(<Harness />);
    expect(getByText("Due to (or as a consequence of) line b")).toBeTruthy();
    expect(getByText("Due to (or as a consequence of) line c")).toBeTruthy();
  });

  it("lets the ICD-11 code be typed in a plain box", () => {
    const { getByLabelText } = render(<Harness />);
    const code = getByLabelText("Line a ICD-11 code") as HTMLInputElement;
    expect(code.disabled).toBe(false);
    fireEvent.change(code, { target: { value: "KB2Z" } });
    expect(formRef.getFieldValue("zD0E77W4rFs")).toBe("KB2Z");
  });
});
