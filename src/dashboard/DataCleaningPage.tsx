import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { observer } from "mobx-react";
import moment from "moment";
import { Alert, Button, DatePicker, Input, Progress, Radio, Select, TreeSelect } from "antd";
import { useStore } from "../Context";
import { dynamicFormStore } from "../forms/DynamicFormStore";
import { FormId } from "../forms/types";
import { APPROVAL_OPTIONS, ApprovalFilter, SEARCH_FIELDS, SearchField } from "../forms/recordSearch";
import { DataCleaningPanel } from "./DataCleaningPanel";
import { PossibleMatchesPanel } from "./PossibleMatchesPanel";
import { MatchRecord } from "./notificationMatch";
import { CLEANING_ASPECTS, CLEANING_PRACTICES, CleaningIssue, CleaningRecord } from "./dataCleaning";
import { LoadedData, Scope, loadDashboard, loadScope } from "./dashboardApi";
import {
  DASH_FORMS,
  DashRecord,
  FORM_COLOR,
  FORM_LABEL,
  OuRef,
  PeriodPreset,
  attachSearch,
  filterRecords,
  inArea,
  periodRange,
} from "./dashboardData";
import "./Dashboard.css";
import "./DataCleaningPage.css";

const { RangePicker } = DatePicker;

const PERIODS: { key: PeriodPreset; label: string }[] = [
  { key: "month", label: "This month" },
  { key: "quarter", label: "Last 3 months" },
  { key: "year", label: "This year" },
  { key: "lastYear", label: "Last year" },
  { key: "custom", label: "Custom" },
];

interface SavedCleaningView {
  preset: PeriodPreset;
  custom: [moment.Moment, moment.Moment] | null;
  forms: FormId[];
  search: string;
  searchField: SearchField;
  approval: ApprovalFilter;
  trail: OuRef[];
}

let savedView: SavedCleaningView | null = null;
let cachedData: { key: string; data: LoadedData; at: number } | null = null;
const CACHE_MS = 10 * 60 * 1000;

export const DataCleaningPage = observer(() => {
  const store = useStore();
  const fetchJson = useCallback((url: string) => store.engine.link.fetch(url, { cache: "no-store" }), [store.engine]);

  const [scope, setScope] = useState<Scope | null>(null);
  const [scopeError, setScopeError] = useState("");
  const [trail, setTrail] = useState<OuRef[]>(savedView ? savedView.trail : []);
  const [preset, setPreset] = useState<PeriodPreset>(savedView ? savedView.preset : "year");
  const [custom, setCustom] = useState<[moment.Moment, moment.Moment] | null>(savedView ? savedView.custom : null);
  const [reloadKey, setReloadKey] = useState(0);
  const [data, setData] = useState<LoadedData | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [forms, setForms] = useState<FormId[]>(savedView ? savedView.forms : DASH_FORMS);
  const [search, setSearch] = useState(savedView ? savedView.search : "");
  const [searchField, setSearchField] = useState<SearchField>(savedView ? savedView.searchField : "all");
  const [approval, setApproval] = useState<ApprovalFilter>(savedView ? savedView.approval : "all");
  const [guideOpen, setGuideOpen] = useState(false);
  const forceReload = useRef(false);
  const restoredView = useRef(!!savedView);
  const requestRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    loadScope(fetchJson)
      .then((s) => {
        if (cancelled) return;
        setScope(s);
        if (!restoredView.current) setTrail(s.roots.length === 1 ? [s.roots[0]] : []);
      })
      .catch(() => !cancelled && setScopeError("Could not read your organisation unit access from DHIS2."));
    return () => {
      cancelled = true;
    };
  }, [fetchJson]);

  const customKey = custom ? `${custom[0].valueOf()}-${custom[1].valueOf()}` : "";
  const range = useMemo(() => periodRange(preset, custom), [preset, customKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rangeKey = `${range[0].valueOf()}-${range[1].valueOf()}`;

  useEffect(() => {
    if (!scope) return;
    const token = ++requestRef.current;
    const current = () => token === requestRef.current;
    const cacheKey = `${scope.roots.map((r) => r.id).join(",")}|${rangeKey}`;
    if (!forceReload.current && cachedData && cachedData.key === cacheKey && Date.now() - cachedData.at < CACHE_MS) {
      setData(cachedData.data);
      setLoading(false);
      setLoadError("");
      return;
    }
    forceReload.current = false;
    setLoading(true);
    setLoadError("");
    setProgress(0);
    setData(null);

    const acc: DashRecord[] = [];
    let dirty = false;
    const flush = (extra?: Partial<LoadedData>) => {
      dirty = false;
      setData({ records: acc.slice(), truncated: [], failed: [], loadedAt: Date.now(), ...extra });
    };
    const timer = window.setInterval(() => current() && dirty && flush(), 700);

    loadDashboard(fetchJson, scope, range, {
      onRecords: (batch) => {
        acc.push(...batch);
        dirty = true;
      },
      onProgress: (loaded, total) => current() && setProgress(total ? Math.min(99, Math.round((loaded / total) * 100)) : 0),
      shouldStop: () => !current(),
    })
      .then((res) => {
        if (!current()) return;
        flush(res);
        if (res.failed.length === 0) {
          cachedData = {
            key: cacheKey,
            data: { records: acc, truncated: res.truncated, failed: res.failed, loadedAt: Date.now() },
            at: Date.now(),
          };
        }
      })
      .catch(() => current() && setLoadError("The cleaning list could not be loaded. Check your connection and try again."))
      .finally(() => {
        window.clearInterval(timer);
        if (current()) setLoading(false);
      });
    return () => window.clearInterval(timer);
  }, [scope, rangeKey, reloadKey, fetchJson]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    savedView = { preset, custom, forms, search, searchField, approval, trail };
  }, [preset, custom, forms, search, searchField, approval, trail]);

  const areaId = trail.length ? trail[trail.length - 1].id : null;
  const records = useMemo(() => attachSearch(data?.records || []), [data]);
  const filtered = useMemo(
    () => filterRecords(records, { forms, month: null, status: "all", search, searchField, approval }, areaId),
    [records, forms, search, searchField, approval, areaId]
  );

  const matchRecords: MatchRecord[] = useMemo(
    () =>
      records
        .filter((r) => inArea(r, areaId))
        .map((r) => ({
          id: r.id,
          form: r.form,
          orgUnit: r.orgUnit,
          caseNumber: r.caseNumber,
          date: r.date,
          facility: r.path.length ? r.path[r.path.length - 1].name : "",
          dataValues: r.raw.dataValues || [],
        })),
    [records, areaId]
  );

  const cleaningRecords: CleaningRecord[] = useMemo(
    () =>
      filtered.map((r) => ({
        id: r.id,
        form: r.form,
        orgUnit: r.orgUnit,
        caseNumber: r.caseNumber,
        date: r.date,
        updatedAt: r.updatedAt,
        flags: r.flags,
        duplicateReason: r.duplicateReason,
        certified: r.certified,
        overdue: r.overdue,
        unlinkedNotification: r.unlinkedNotification,
        approval: r.approval,
        dataValues: r.raw.dataValues || [],
      })),
    [filtered]
  );

  const orgUnitIndex = useMemo(() => {
    const m = new Map<string, any>();
    (store.userOrgUnits || []).forEach((u: any) => m.set(u.id, u));
    return m;
  }, [store.userOrgUnits]);

  const treeData = useMemo(() => {
    if (!scope) return [];
    const rootIds = new Set(scope.roots.map((r) => r.id));
    const out: any[] = [];
    const have = new Set<string>();
    (store.userOrgUnits || []).forEach((u: any) => {
      const inScope = rootIds.has(u.id) || (u.path || "").split("/").some((id: string) => rootIds.has(id));
      if (!inScope) return;
      have.add(u.id);
      out.push({ id: u.id, pId: rootIds.has(u.id) ? "" : u.parent?.id || u.pId || "", value: u.id, title: u.name, isLeaf: !!u.leaf });
    });
    scope.roots.forEach((r) => {
      if (!have.has(r.id)) out.push({ id: r.id, pId: "", value: r.id, title: r.name, isLeaf: false });
    });
    return out;
  }, [scope, store.userOrgUnits]);

  const pickArea = (id?: string) => {
    if (!scope) return;
    if (!id) {
      setTrail(scope.roots.length === 1 ? [scope.roots[0]] : []);
      return;
    }
    const rootIds = scope.roots.map((r) => r.id);
    const ids: string[] = ((orgUnitIndex.get(id) || {}).path || "").split("/").filter(Boolean);
    const rootAt = ids.findIndex((x) => rootIds.includes(x));
    const chain: OuRef[] = (rootAt >= 0 ? ids.slice(rootAt) : [id])
      .map((x) => orgUnitIndex.get(x) || scope.roots.find((r) => r.id === x))
      .filter(Boolean)
      .map((x: any) => ({ id: x.id, name: x.name, level: x.level }));
    setTrail(chain.length ? chain : [{ id, name: id, level: 0 }]);
  };

  const toggleForm = (f: FormId) => {
    setForms((cur) => {
      const next = cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f];
      return next.length ? next : DASH_FORMS;
    });
  };

  const openRecord = (issue: CleaningIssue) => {
    const record = filtered.find((row) => row.id === issue.recordId) || records.find((row) => row.id === issue.recordId);
    if (!record) return;
    let target = record;
    let fields = issue.fields || [];
    if (issue.kind === "unapproved" && record.form !== "mccod") {
      const linked = (record.raw.dataValues || []).find((entry) => entry.dataElement === "ZkNDFfFSTYg");
      const raw = linked?.value == null ? "" : String(linked.value).trim();
      const uid = raw.includes(":") ? raw.split(":")[0] : raw;
      const certificate =
        records.find((row) => row.form === "mccod" && row.id === uid) ||
        records.find((row) => row.form === "mccod" && row.caseNumber && row.caseNumber === record.caseNumber);
      if (certificate) {
        target = certificate;
        fields = ["twVlVWM3ffz"];
      }
    }
    dynamicFormStore.pendingCleaningFocus = {
      fields,
      label: issue.label,
      detail: issue.detail,
    };
    dynamicFormStore.pendingEditEvent = {
      ...target.raw,
      eventDate: target.raw.occurredAt,
      lastUpdated: target.raw.updatedAt,
    };
    store.setSelectedOrgUnit(target.orgUnit);
    store.returnToCleaning = true; // opened from the cleaning page
    store.returnToDashboard = false;
    store.openModule(target.form);
  };

  const rootLabel = scope && scope.roots.length
    ? scope.roots.length === 1
      ? scope.roots[0].name
      : `${scope.roots.length} areas`
    : "";

  return (
    <div className="dash clean-page">
      <div className="dash-topbar">
        {guideOpen ? (
          <button className="dash-back" onClick={() => setGuideOpen(false)}>← Data cleaning</button>
        ) : (
          <button className="dash-back" onClick={store.goHome}>← All forms</button>
        )}
        <div className="dash-title">
          <h1>{guideOpen ? "What cleaning checks" : "Data cleaning"}</h1>
          {rootLabel && !guideOpen && <span className="dash-scope">{rootLabel}</span>}
        </div>
        <div className="dash-top-actions">
          {!guideOpen && (
            <>
              <span className="dash-updated">{data ? `Updated ${moment(data.loadedAt).format("HH:mm")}` : ""}</span>
              <Button onClick={() => setGuideOpen(true)}>What cleaning checks</Button>
              <Button
                onClick={() => {
                  forceReload.current = true;
                  setReloadKey((k) => k + 1);
                }}
                loading={loading}
              >
                Refresh
              </Button>
            </>
          )}
        </div>
      </div>

      {scopeError && !guideOpen && <Alert type="error" showIcon message={scopeError} style={{ marginBottom: 12 }} />}

      {guideOpen && (
        <section className="clean-aspects">
          <h2>What cleaning checks</h2>
          <p>
            Each finding belongs to one of these aspects. Together they cover the checks needed for complete, consistent and usable death records.
          </p>
          <div className="clean-aspect-grid">
            {CLEANING_ASPECTS.map((aspect) => (
              <article key={aspect.id}>
                <h3>{aspect.title}</h3>
                <p>{aspect.detail}</p>
              </article>
            ))}
          </div>
          <h2>What else to consider</h2>
          <div className="clean-aspect-grid">
            {CLEANING_PRACTICES.map((practice) => (
              <article key={practice.title}>
                <h3>{practice.title}</h3>
                <p>{practice.detail}</p>
              </article>
            ))}
          </div>
          <Button type="primary" onClick={() => setGuideOpen(false)}>Back to data cleaning</Button>
        </section>
      )}

      {!guideOpen && (
      <>
      <div className="dash-controls">
        <div className="dash-control dash-control--area">
          <label>Area or facility</label>
          <TreeSelect
            showSearch
            allowClear
            size="small"
            treeDataSimpleMode
            treeNodeFilterProp="title"
            style={{ width: "100%" }}
            dropdownStyle={{ maxHeight: 400, minWidth: 340, overflow: "auto" }}
            placeholder="Search any region, district or facility…"
            value={areaId || undefined}
            treeData={treeData}
            onChange={(v: any) => pickArea(v || undefined)}
          />
        </div>
        <div className="dash-control">
          <label>Period</label>
          <Radio.Group value={preset} onChange={(e) => setPreset(e.target.value)} buttonStyle="solid" size="small">
            {PERIODS.map((p) => <Radio.Button key={p.key} value={p.key}>{p.label}</Radio.Button>)}
          </Radio.Group>
          {preset === "custom" && (
            <RangePicker
              size="small"
              value={custom}
              onChange={(v) => setCustom(v && v[0] && v[1] ? [v[0], v[1]] : null)}
              disabledDate={(d) => !!d && d.isAfter(moment(), "day")}
            />
          )}
        </div>
        <div className="dash-control">
          <label>Forms</label>
          <div className="dash-chips">
            {DASH_FORMS.map((f) => {
              const on = forms.includes(f);
              return (
                <button
                  key={f}
                  className={`dash-chip${on ? " is-on" : ""}`}
                  style={on ? { borderColor: FORM_COLOR[f], background: FORM_COLOR[f] } : undefined}
                  onClick={() => toggleForm(f)}
                >
                  {FORM_LABEL[f]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="dash-control dash-control--grow">
          <label>Search</label>
          <div className="dash-search">
            <Select size="small" value={searchField} onChange={(v: SearchField) => setSearchField(v)} style={{ width: 170 }} aria-label="Search in">
              {SEARCH_FIELDS.map((f) => (
                <Select.Option key={f.value} value={f.value}>{f.label}</Select.Option>
              ))}
            </Select>
            <Input.Search
              allowClear
              size="small"
              placeholder="Case no., IP no., name, NIN, place, area"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="dash-control">
          <label>Approval</label>
          <Select size="small" value={approval} onChange={(v: ApprovalFilter) => setApproval(v)} style={{ width: 150 }}>
            {APPROVAL_OPTIONS.map((o) => (
              <Select.Option key={o.value} value={o.value}>{o.label}</Select.Option>
            ))}
          </Select>
        </div>
      </div>

      {loading && (
        <div className="dash-loading">
          <Progress percent={progress} size="small" status="active" />
          <span>{data ? `Loaded ${data.records.length.toLocaleString()} records so far…` : "Loading records from DHIS2…"}</span>
        </div>
      )}
      {loadError && <Alert type="error" showIcon message={loadError} style={{ marginBottom: 12 }} />}
      {data && data.failed.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Some records could not be loaded"
          description={`${data.failed.map((f) => `${FORM_LABEL[f.form]} (${f.area})`).join(", ")}. Press Refresh to try again.`}
        />
      )}
      {data && data.truncated.length > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Very large period"
          description={`${data.truncated.map((f) => FORM_LABEL[f]).join(", ")}: only the most recent 30,000 records per area were loaded. Choose a shorter period for a complete cleaning list.`}
        />
      )}

      <PossibleMatchesPanel
        records={matchRecords}
        forms={forms}
        loading={loading}
        onOpen={(recordId, form) => {
          const record = filtered.find((row) => row.id === recordId) || records.find((row) => row.id === recordId);
          if (!record) return;
          dynamicFormStore.pendingCleaningFocus = null;
          dynamicFormStore.pendingEditEvent = {
            ...record.raw,
            eventDate: record.raw.occurredAt,
            lastUpdated: record.raw.updatedAt,
          };
          store.setSelectedOrgUnit(record.orgUnit);
          store.returnToCleaning = true;
          store.returnToDashboard = false;
          store.openModule(form);
        }}
        onChanged={() => {
          forceReload.current = true;
          cachedData = null;
          setReloadKey((k) => k + 1);
        }}
      />
      <DataCleaningPanel
        records={cleaningRecords}
        onOpen={(issue) => openRecord(issue)}
        onChanged={() => {
          forceReload.current = true;
          cachedData = null;
          setReloadKey((k) => k + 1);
        }}
      />
      </>
      )}
    </div>
  );
});
