import moment from "moment";
import { FormId } from "../forms/types";

export interface MatchRecord {
  id: string;
  form: FormId;
  orgUnit: string;
  caseNumber: string;
  date: string;
  facility?: string;
  dataValues: { dataElement: string; value: string }[];
}

export interface PossibleMatch {
  key: string;
  notificationId: string;
  reviewId: string;
  notificationForm: FormId;
  reviewForm: FormId;
  orgUnit: string;
  facility: string;
  notificationCase: string;
  reviewCase: string;
  notificationName: string;
  reviewName: string;
  reasons: string[];
  score: number;
}

const REVIEW_OF: Partial<Record<FormId, FormId>> = { mdn: "mdr", pdn: "pdr" };

const valuesOf = (record: MatchRecord) => {
  const out: Record<string, string> = {};
  (record.dataValues || []).forEach((entry) => {
    out[entry.dataElement] = entry.value == null ? "" : String(entry.value).trim();
  });
  return out;
};

const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

const initialsOf = (name: string) =>
  name
    .split(/[^A-Za-z]+/)
    .filter(Boolean)
    .map((part) => part[0].toLowerCase())
    .join("");

const namesMatch = (left: string, right: string) => {
  const a = compact(left);
  const b = compact(right);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length <= 4 && a === initialsOf(right)) return true;
  if (b.length <= 4 && b === initialsOf(left)) return true;
  return a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a));
};

const sameText = (left: string, right: string) => {
  const a = compact(left);
  const b = compact(right);
  return !!a && a === b;
};

const dayGap = (left: string, right: string) => {
  if (!left || !right) return null;
  const a = moment(left);
  const b = moment(right);
  if (!a.isValid() || !b.isValid()) return null;
  return Math.abs(a.diff(b, "days"));
};

const profile = (record: MatchRecord) => {
  const values = valuesOf(record);
  if (record.form === "mdn") {
    return {
      name: values.HCbRydAAt1T || "",
      nin: values.j9euMjl5QGc || "",
      ips: [values.YNXzLwM2R6p || ""],
      age: values.rXcIphzS2GV || "",
      district: values.MwBfsz2pc0j || "",
      village: values.WFSWhrHOUFl || "",
      date: values.qWAqTjmR6Dj || record.date,
    };
  }
  if (record.form === "mdr") {
    return {
      name: values.FIfoObQJvNp || "",
      nin: values.CupbOInqvJI || "",
      ips: [values.BRtcz4HV7Ak || ""],
      age: values.iJqBq0kQtWO || "",
      district: values.FHmHV9mElbD || "",
      village: values.hcu4LCAMSkz || "",
      date: values.WzauwhVOwM0 || record.date,
    };
  }
  if (record.form === "pdn") {
    return {
      name: values.ARHfUa6Z9qs || "",
      nin: "",
      ips: [values.XYcqirdNu2m || ""],
      age: "",
      district: values.ro2ycn9f2UP || "",
      village: values.WH6mqVqUyjY || "",
      date: values.f4iqSVSIif1 || record.date,
    };
  }
  return {
    name: values.xpJgWYFpvht || "",
    nin: values.vBw7yUMmNqE || values.NEW_pdr_mother_nin || "",
    ips: [values.H34bcwaOliX || "", values.eb82Wa1qOS8 || ""],
    age: values.hTYVRRvhYEt || "",
    district: values.t5nTEmlScSt || "",
    village: values.T0f4UTwxd6Q || "",
    date: values.Dq9aH0aZ2wb || values.RpkIvgOOZJt || record.date,
  };
};

const ipsMatch = (left: string[], right: string[]) =>
  left.some((a) => right.some((b) => sameText(a, b)));

const compare = (notification: MatchRecord, review: MatchRecord): { score: number; reasons: string[] } => {
  const left = profile(notification);
  const right = profile(review);
  const reasons: string[] = [];
  let score = 0;
  if (sameText(left.nin, right.nin)) {
    score += 5;
    reasons.push("Same NIN");
  }
  if (ipsMatch(left.ips, right.ips)) {
    score += 4;
    reasons.push("Same IP number");
  }
  if (namesMatch(left.name, right.name)) {
    score += 3;
    reasons.push("Name or initials match");
  }
  if (left.age && right.age && compact(left.age) === compact(right.age)) {
    score += 1;
    reasons.push("Same age");
  }
  if (sameText(left.district, right.district)) {
    score += 1;
    reasons.push("Same district");
  }
  if (sameText(left.village, right.village)) {
    score += 1;
    reasons.push("Same village");
  }
  const gap = dayGap(left.date, right.date);
  if (gap != null && gap <= 3) {
    score += 2;
    reasons.push("Dates are within 3 days");
  } else if (gap != null && gap <= 14) {
    score += 1;
    reasons.push("Dates are within 14 days");
  }
  if (notification.caseNumber && review.caseNumber && compact(notification.caseNumber) === compact(review.caseNumber)) {
    score += 2;
    reasons.push("Same case number");
  }
  return { score, reasons };
};

const strongEnough = (score: number, reasons: string[]) =>
  reasons.includes("Same NIN") ||
  reasons.includes("Same IP number") ||
  (reasons.includes("Name or initials match") && score >= 4) ||
  score >= 6;

/** Possible notification/review pairs that a person should confirm before a case number is shared. */
export const findPossibleMatches = (records: MatchRecord[]): PossibleMatch[] => {
  const notifications = records.filter((record) => record.form === "mdn" || record.form === "pdn");
  const reviewsByPlace = new Map<string, MatchRecord[]>();
  records.forEach((record) => {
    if (record.form !== "mdr" && record.form !== "pdr") return;
    const key = `${record.form}|${record.orgUnit}`;
    const list = reviewsByPlace.get(key) || [];
    list.push(record);
    reviewsByPlace.set(key, list);
  });
  const matches: PossibleMatch[] = [];

  notifications.forEach((notification) => {
    const reviewForm = REVIEW_OF[notification.form];
    const candidates = (reviewsByPlace.get(`${reviewForm}|${notification.orgUnit}`) || [])
      .map((review) => ({ review, ...compare(notification, review) }))
      .filter((item) => strongEnough(item.score, item.reasons))
      .filter((item) => {
        const sameCase =
          !!notification.caseNumber.trim() &&
          compact(notification.caseNumber) === compact(item.review.caseNumber);
        return !sameCase;
      })
      .sort((a, b) => b.score - a.score || a.review.id.localeCompare(b.review.id))
      .slice(0, 5);

    candidates.forEach((item) => {
      const left = profile(notification);
      const right = profile(item.review);
      matches.push({
        key: `${notification.id}:${item.review.id}`,
        notificationId: notification.id,
        reviewId: item.review.id,
        notificationForm: notification.form,
        reviewForm: item.review.form,
        orgUnit: notification.orgUnit,
        facility: notification.facility || item.review.facility || "",
        notificationCase: notification.caseNumber,
        reviewCase: item.review.caseNumber,
        notificationName: left.name,
        reviewName: right.name,
        reasons: item.reasons,
        score: item.score,
      });
    });
  });

  return matches.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
};

/** The case number that should be shared after a match is confirmed. */
export const sharedCaseNumber = (notificationCase: string, reviewCase: string) =>
  reviewCase.trim() || notificationCase.trim();
