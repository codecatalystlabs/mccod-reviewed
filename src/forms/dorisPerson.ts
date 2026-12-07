import moment from "moment";

/**
 * Who the WHO DORIS underlying-cause computation is told the deceased is.
 *
 * A perinatal review describes the baby. DORIS used to be told it was a pregnant
 * woman (sex female, maternal-death flags set), so every baby cause such as birth
 * asphyxia, sepsis or prematurity came back as a maternal cause.
 */
export interface DorisPerson {
  sex: string;
  estimatedAge: string;
  dateBirth: string;
  dateDeath: string;
  maternalDeathWasPregnant: string;
  maternalDeathPregnancyContribute: string;
  timeFromPregnancy: string;
}

const toMoment = (value: any) => {
  if (value === undefined || value === null || value === "") return null;
  const m = moment.isMoment(value) ? value : moment(value);
  return m.isValid() ? m : null;
};

const isoDuration = (amount: any, unit: "minutes" | "hours" | "days") => {
  const n = Number(amount);
  if (amount === undefined || amount === null || amount === "" || !Number.isFinite(n) || n < 0) return "";
  return moment.duration(n, unit).toISOString();
};

export const dorisSexCode = (sexName: string) =>
  /female/i.test(sexName) ? "2" : /male/i.test(sexName) ? "1" : "9";

/** The baby of a perinatal death review: its own sex, age and dates, and not a maternal death. */
export const perinatalDorisPerson = (baby: {
  sexName?: string;
  delivery?: any;
  death?: any;
  ageMinutes?: any;
  ageHours?: any;
  ageDays?: any;
}): DorisPerson => {
  const born = toMoment(baby.delivery);
  const died = toMoment(baby.death);
  let estimatedAge = "";
  if (born && died && !died.isBefore(born)) {
    estimatedAge = moment.duration(died.diff(born, "minutes"), "minutes").toISOString();
  } else {
    estimatedAge =
      isoDuration(baby.ageDays, "days") ||
      isoDuration(baby.ageHours, "hours") ||
      isoDuration(baby.ageMinutes, "minutes");
  }
  return {
    sex: dorisSexCode(baby.sexName || ""),
    estimatedAge,
    dateBirth: born ? born.toISOString() : "",
    dateDeath: died ? died.toISOString() : "",
    maternalDeathWasPregnant: "9",
    maternalDeathPregnancyContribute: "9",
    timeFromPregnancy: "9",
  };
};
