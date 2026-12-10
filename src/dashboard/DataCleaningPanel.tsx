import React, { useMemo, useState } from "react";
import { Button, Modal, Select, Table, Tag, message } from "antd";
import { dynamicFormStore } from "../forms/DynamicFormStore";
import { CleaningIssue as Issue } from "./dataCleaning";
import { FORM_LABEL } from "./dashboardData";
import "./DataCleaningPanel.css";
import {
  CLEANING_ASPECTS,
  CLEANING_LABEL,
  CleaningAspect,
  CleaningIssue,
  CleaningKind,
  CleaningRecord,
  aspectCounts,
  cleaningCounts,
  inspectRecords,
  laterDuplicateCopies,
} from "./dataCleaning";

interface Props {
  records: CleaningRecord[];
  onOpen?: (issue: Issue) => void;
  onChanged: () => void | Promise<void>;
}

const KIND_OPTIONS = (Object.keys(CLEANING_LABEL) as CleaningKind[]).map((kind) => ({
  value: kind,
  label: CLEANING_LABEL[kind],
}));

export const DataCleaningPanel = ({ records, onOpen, onChanged }: Props) => {
  const [kind, setKind] = useState<CleaningKind | "all">("all");
  const [aspect, setAspect] = useState<CleaningAspect | "all">("all");
  const [fixableOnly, setFixableOnly] = useState<"all" | "fixable" | "review">("all");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const issues = useMemo(() => inspectRecords(records), [records]);
  const counts = useMemo(() => cleaningCounts(issues), [issues]);
  const byAspect = useMemo(() => aspectCounts(issues), [issues]);
  const shown = issues.filter(
    (issue) =>
      (kind === "all" || issue.kind === kind) &&
      (aspect === "all" || issue.aspect === aspect) &&
      (fixableOnly === "all" || (fixableOnly === "fixable" ? issue.fixable : !issue.fixable))
  );
  const cleanRecords = records.filter((record) => !issues.some((issue) => issue.recordId === record.id)).length;
  const fixableRecords = useMemo(() => {
    const byRecord = new Map<string, CleaningIssue[]>();
    issues.filter((issue) => issue.fixable && issue.changes.length).forEach((issue) => {
      const list = byRecord.get(issue.recordId) || [];
      list.push(issue);
      byRecord.set(issue.recordId, list);
    });
    return byRecord;
  }, [issues]);
  const missing = records.filter((record) => !record.caseNumber.trim());
  const laterCopies = useMemo(() => laterDuplicateCopies(records), [records]);

  const applySafeFixes = () => {
    const entries = Array.from(fixableRecords.entries());
    if (!entries.length) {
      message.info("No safe field cleanups are waiting.");
      return;
    }
    Modal.confirm({
      title: "Apply safe cleanups?",
      content: `${entries.length} record${entries.length === 1 ? "" : "s"} will have extra spaces, blank stored values, NIN spacing, linked ids, or boolean spelling corrected. Clinical answers stay as entered. Duplicates and records that need correction are left for review.`,
      okText: "Apply cleanups",
      cancelText: "Cancel",
      onOk: async () => {
        setBusy(true);
        let cleaned = 0;
        let failed = 0;
        for (let i = 0; i < entries.length; i++) {
          setProgress(`Cleaning ${i + 1} of ${entries.length}`);
          const [recordId, list] = entries[i];
          const changes = list.reduce<{ dataElement: string; to: string | null }[]>(
            (all, issue) => all.concat(issue.changes.map((change) => ({ dataElement: change.dataElement, to: change.to }))),
            []
          );
          const ok = await dynamicFormStore.applyRecordChanges(recordId, changes);
          if (ok) cleaned += 1;
          else failed += 1;
        }
        setProgress("");
        setBusy(false);
        if (cleaned) message.success(`${cleaned} record${cleaned === 1 ? "" : "s"} cleaned`);
        if (failed) message.error(`${failed} record${failed === 1 ? "" : "s"} could not be cleaned`);
        await onChanged();
      },
    });
  };

  const generateMissing = () => {
    if (!missing.length) return;
    Modal.confirm({
      title: "Generate missing case numbers?",
      content: `${missing.length} record${missing.length === 1 ? "" : "s"} in this cleaning list ${missing.length === 1 ? "has" : "have"} no case number.`,
      okText: "Generate all",
      cancelText: "Cancel",
      onOk: async () => {
        setBusy(true);
        try {
          const result = await dynamicFormStore.assignMissingCaseNumbers(
            missing.map((record) => ({ form: record.form, event: record.id, orgUnit: record.orgUnit }))
          );
          if (result.assigned) message.success(`${result.assigned} case number${result.assigned === 1 ? "" : "s"} generated`);
          if (result.failed) message.error(`${result.failed} record${result.failed === 1 ? "" : "s"} could not be numbered`);
          if (result.denied) message.error(`${result.denied} record${result.denied === 1 ? "" : "s"} left unchanged because you do not have the right to read or write ${result.denied === 1 ? "it" : "them"}.`);
          await onChanged();
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const removeLaterCopies = () => {
    if (!laterCopies.length) return;
    Modal.confirm({
      title: "Delete later duplicate copies?",
      content: `${laterCopies.length} later record${laterCopies.length === 1 ? "" : "s"} share a case number with an earlier record at the same facility and form. The earliest record of each case number is kept. This cannot be undone. Confirm only if you want to delete the later copies.`,
      okText: "Yes, delete later copies",
      cancelText: "Keep records",
      onOk: async () => {
        setBusy(true);
        let removed = 0;
        let failed = 0;
        for (let i = 0; i < laterCopies.length; i++) {
          setProgress(`Deleting ${i + 1} of ${laterCopies.length}`);
          const ok = await dynamicFormStore.deleteRecord(laterCopies[i].id);
          if (ok) removed += 1;
          else failed += 1;
        }
        setProgress("");
        setBusy(false);
        if (removed) message.success(`${removed} later duplicate${removed === 1 ? "" : "s"} deleted`);
        if (failed) message.error(`${failed} duplicate${failed === 1 ? "" : "s"} could not be deleted`);
        await onChanged();
      },
    });
  };

  const download = () => {
    const header = ["Case number", "Form", "Aspect", "Issue", "Detail", "Can clean"];
    const lines = [header.join(",")].concat(
      shown.map((issue) =>
        [issue.caseNumber || issue.recordId, FORM_LABEL[issue.form], issue.aspect, issue.label, issue.detail, issue.fixable ? "Yes" : "Review"]
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(",")
      )
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "data-cleaning.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const columns: any[] = [
    {
      title: "Case number",
      key: "case",
      render: (_: any, issue: CleaningIssue) => issue.caseNumber || "—",
    },
    {
      title: "Form",
      key: "form",
      render: (_: any, issue: CleaningIssue) => FORM_LABEL[issue.form],
    },
    {
      title: "Aspect",
      key: "aspect",
      render: (_: any, issue: CleaningIssue) => CLEANING_ASPECTS.find((item) => item.id === issue.aspect)?.title || issue.aspect,
    },
    {
      title: "Issue",
      key: "kind",
      render: (_: any, issue: CleaningIssue) => (
        <Tag color={issue.fixable ? "blue" : "orange"}>{issue.label}</Tag>
      ),
    },
    {
      title: "Detail",
      key: "detail",
      render: (_: any, issue: CleaningIssue) => issue.detail,
    },
    {
      title: "",
      key: "open",
      render: (_: any, issue: CleaningIssue) =>
        onOpen ? (
          <Button
            size="small"
            onClick={(event) => {
              event.stopPropagation();
              onOpen(issue);
            }}
          >
            Open
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="dash-card dash-cleaning" data-html2canvas-ignore="true">
      <div className="dash-card-head">
        <h3>Findings</h3>
        <span className="dash-card-hint">
          {issues.length} finding{issues.length === 1 ? "" : "s"} in {records.length} record{records.length === 1 ? "" : "s"}. {cleanRecords} record{cleanRecords === 1 ? "" : "s"} {cleanRecords === 1 ? "has" : "have"} no finding.
        </span>
      </div>
      <p className="dash-cleaning-note">
        Safe cleanups correct extra spaces, blank values stored as spaces, hidden characters, NIN spacing, linked certificate ids, and boolean spelling.
        Missing case numbers can be generated. Later copies that share a case number can be deleted after confirmation.
        Missing answers, invalid values, duplicates by NIN or IP number, and values that need a clinical decision stay listed for review.
      </p>
      <div className="dash-cleaning-counts">
        {CLEANING_ASPECTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dash-cleaning-count${aspect === item.id ? " is-active" : ""}`}
            onClick={() => setAspect((current) => (current === item.id ? "all" : item.id))}
            title={item.detail}
          >
            <strong>{byAspect[item.id] || 0}</strong>
            <span>{item.title}</span>
          </button>
        ))}
      </div>
      <div className="dash-cleaning-counts">
        {KIND_OPTIONS.filter((option) => counts[option.value]).map((option) => (
          <button
            key={option.value}
            type="button"
            className={`dash-cleaning-count${kind === option.value ? " is-active" : ""}`}
            onClick={() => setKind((current) => (current === option.value ? "all" : option.value))}
          >
            <strong>{counts[option.value]}</strong>
            <span>{option.label}</span>
          </button>
        ))}
        {!issues.length && <span>No cleaning findings in this view.</span>}
      </div>
      <div className="dash-cleaning-actions">
        <Select
          value={aspect}
          onChange={(value: CleaningAspect | "all") => setAspect(value)}
          style={{ width: 180 }}
          aria-label="Cleaning aspect"
        >
          <Select.Option value="all">All aspects</Select.Option>
          {CLEANING_ASPECTS.map((item) => (
            <Select.Option key={item.id} value={item.id}>{item.title}</Select.Option>
          ))}
        </Select>
        <Select
          value={fixableOnly}
          onChange={(value: "all" | "fixable" | "review") => setFixableOnly(value)}
          style={{ width: 160 }}
          aria-label="Cleaning action"
        >
          <Select.Option value="all">All findings</Select.Option>
          <Select.Option value="fixable">Safe to clean</Select.Option>
          <Select.Option value="review">Needs review</Select.Option>
        </Select>
        <Select
          value={kind}
          onChange={(value: CleaningKind | "all") => setKind(value)}
          style={{ width: 240 }}
          aria-label="Cleaning issue"
        >
          <Select.Option value="all">All findings</Select.Option>
          {KIND_OPTIONS.map((option) => (
            <Select.Option key={option.value} value={option.value}>{option.label}</Select.Option>
          ))}
        </Select>
        <Button type="primary" loading={busy} onClick={applySafeFixes} disabled={!fixableRecords.size}>
          Apply safe cleanups
        </Button>
        <Button loading={busy} onClick={generateMissing} disabled={!missing.length}>
          Generate missing case numbers
        </Button>
        <Button loading={busy} onClick={removeLaterCopies} disabled={!laterCopies.length}>
          Delete later duplicate copies
        </Button>
        <Button onClick={download} disabled={!issues.length}>
          Download cleaning list
        </Button>
        {progress && <span>{progress}</span>}
      </div>
      <Table
        size="small"
        rowKey="key"
        columns={columns}
        dataSource={shown}
        pagination={{ pageSize: 12, hideOnSinglePage: true }}
        scroll={{ x: true }}
        locale={{ emptyText: "No findings of this kind" }}
        onRow={(issue: CleaningIssue) => ({
          onClick: () => onOpen?.(issue),
          style: onOpen ? { cursor: "pointer" } : undefined,
        })}
      />
    </div>
  );
};
