import type { Section } from "./api";

export type Page =
  | "inicio"
  | "matricula"
  | "historial"
  | "malla"
  | "admin"
  | "oferta"
  | "demanda"
  | "alumnos"
  | "auditoria"
  | "docencia"
  | "perfil";

export const days = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

export function explain(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export function fmt(t: string) {
  return new Date(t).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function overlap(a: Section, b: Section) {
  if (a.period_code && b.period_code && a.period_code !== b.period_code) {
    return false;
  }
  if (a.period_id && b.period_id && a.period_id !== b.period_id) {
    return false;
  }
  return a.meetings.some((x) =>
    b.meetings.some(
      (y) => x.day === y.day && x.start < y.end && y.start < x.end,
    ),
  );
}
