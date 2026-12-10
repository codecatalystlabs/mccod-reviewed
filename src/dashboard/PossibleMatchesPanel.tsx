import React, { useMemo, useState } from "react";
import { Button, Modal, Table, message } from "antd";
import { dynamicFormStore } from "../forms/DynamicFormStore";
import { FORM_LABEL } from "./dashboardData";
import { MatchRecord, PossibleMatch, findPossibleMatches, sharedCaseNumber } from "./notificationMatch";
import "./DataCleaningPanel.css";

interface Props {
  records: MatchRecord[];
  forms?: MatchRecord["form"][];
  loading?: boolean;
  onOpen?: (recordId: string, form: MatchRecord["form"]) => void;
  onChanged: () => void | Promise<void>;
}

export const PossibleMatchesPanel = ({ records, forms, loading, onOpen, onChanged }: Props) => {
  const matches = useMemo(() => {
    if (loading) return [];
    const found = findPossibleMatches(records);
    return found.filter((match) => {
      if (forms && forms.length && !forms.includes(match.notificationForm) && !forms.includes(match.reviewForm)) return false;
      return true;
    });
  }, [records, forms, loading]);
  const [busy, setBusy] = useState("");

  const confirmMatch = (match: PossibleMatch) => {
    const planned = sharedCaseNumber(match.notificationCase, match.reviewCase);
    const target = match.reviewCase.trim()
      ? match.notificationCase.trim() === planned
        ? ""
        : "the notification"
      : match.notificationCase.trim()
        ? "the review"
        : "";
    Modal.confirm({
      title: "Confirm these records are the same death?",
      content: planned
        ? target
          ? `Case number ${planned} will be filled into ${target}. Confirm only if this notification and review are the same death.`
          : `Both records already use case number ${planned}. Confirming leaves that number unchanged.`
        : "Neither record has a case number. One will be generated and filled into both forms. Confirm only if this notification and review are the same death.",
      okText: "Yes, they are the same death",
      cancelText: "Not confirmed",
      onOk: async () => {
        setBusy(match.key);
        try {
          const result = await dynamicFormStore.shareCaseNumberAfterConfirm(
            { form: match.notificationForm, event: match.notificationId },
            { form: match.reviewForm, event: match.reviewId }
          );
          if (result.ok) message.success(`Case number ${result.caseNumber} is now on both records`);
          else message.error(result.message || "The case number could not be shared.");
          if (result.ok) await onChanged();
        } finally {
          setBusy("");
        }
      },
    });
  };

  const columns: any[] = [
    {
      title: "Facility",
      key: "facility",
      render: (_: any, match: PossibleMatch) => match.facility || "—",
    },
    {
      title: "Notification",
      key: "notification",
      render: (_: any, match: PossibleMatch) => (
        <div>
          <div>{FORM_LABEL[match.notificationForm]}</div>
          <div>{match.notificationName || "—"}</div>
          <div>{match.notificationCase || "No case number"}</div>
        </div>
      ),
    },
    {
      title: "Review",
      key: "review",
      render: (_: any, match: PossibleMatch) => (
        <div>
          <div>{FORM_LABEL[match.reviewForm]}</div>
          <div>{match.reviewName || "—"}</div>
          <div>{match.reviewCase || "No case number"}</div>
        </div>
      ),
    },
    {
      title: "Why they may match",
      key: "reasons",
      render: (_: any, match: PossibleMatch) => match.reasons.join("; "),
    },
    {
      title: "",
      key: "actions",
      render: (_: any, match: PossibleMatch) => (
        <div className="dash-cleaning-actions">
          {onOpen && (
            <>
              <Button size="small" onClick={() => onOpen(match.notificationId, match.notificationForm)}>Notification</Button>
              <Button size="small" onClick={() => onOpen(match.reviewId, match.reviewForm)}>Review</Button>
            </>
          )}
          <Button size="small" type="primary" loading={busy === match.key} onClick={() => confirmMatch(match)}>
            Confirm
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="dash-card dash-cleaning" data-html2canvas-ignore="true">
      <div className="dash-card-head">
        <h3>Possible notification and review matches</h3>
        <span className="dash-card-hint">
          {loading
            ? "Comparing notifications and reviews after the records finish loading"
            : `${matches.length} possible pair${matches.length === 1 ? "" : "s"} waiting for confirmation`}
        </span>
      </div>
      <p className="dash-cleaning-note">
        Notifications and reviews at the same facility are compared by name or initials, NIN, IP number, age, district, and dates.
        A pair is listed when those answers point to the same death and the records do not already share a case number.
        Confirming fills the available case number into the other form.
      </p>
      <Table
        size="small"
        rowKey="key"
        columns={columns}
        dataSource={matches}
        pagination={{ pageSize: 8, hideOnSinglePage: true }}
        scroll={{ x: true }}
        locale={{ emptyText: loading ? "Possible matches appear when the records have finished loading." : "No possible notification and review matches in this view." }}
      />
    </div>
  );
};
