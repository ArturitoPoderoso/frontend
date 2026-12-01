import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock3,
  Download,
  GraduationCap,
  Lock,
  Search,
} from "lucide-react";

import {
  api,
  downloadReceipt,
  type Catalog,
  type Course,
  type Enrollment,
  type Grade,
  type Identity,
} from "../api";
import { Badge, Stat, Timetable } from "./Shared";
import { explain, fmt, overlap, type Page } from "../utils";

interface ConvalidationMatch {
  old_code: string;
  old_name: string;
  old_grade: number;
  new_code: string;
  new_name: string;
}

interface ConvalidationUnmatched {
  old_code: string;
  old_name: string;
  old_grade: number;
}

interface Convalidation {
  active: boolean;
  done: boolean;
  matches?: ConvalidationMatch[];
  unmatched?: ConvalidationUnmatched[];
}

export default function StudentPage({
  page,
  me,
  inform,
  reloadMe,
}: {
  page: Page;
  me: Identity;
  inform: (s: string) => void;
  reloadMe: () => Promise<unknown>;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [pre, setPre] = useState<{ course_id: number; section_id: number }[]>(
    [],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [selectedSemester, setSelectedSemester] = useState<number | null>(null);
  const [convalidation, setConvalidation] = useState<Convalidation | null>(
    null,
  );
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  const refresh = useCallback(async (isBackground = false) => {
    try {
      if (isBackground) {
        if (pageRef.current !== "matricula" && pageRef.current !== "inicio") {
          return;
        }
        const [c, e] = await Promise.all([
          api<Catalog>("/catalog/"),
          api<Enrollment[]>("/enrollments/"),
        ]);
        setCatalog(c);
        setEnrollments(e);
        return;
      }
      const [c, g, e, p, conv] = await Promise.all([
        api<Catalog>("/catalog/"),
        api<Grade[]>("/grades/"),
        api<Enrollment[]>("/enrollments/"),
        api<{ course_id: number; section_id: number }[]>("/preselection/"),
        api<Convalidation>("/me/convalidation/").catch(() => null),
      ]);
      setCatalog(c);
      setGrades(g);
      setEnrollments(e);
      setPre(p);
      setConvalidation(conv);
      setSelected(
        Object.fromEntries(
          p.map((x) => [x.course_id, x.section_id || x.course_id]),
        ),
      );
    } catch (e) {
      if (!isBackground) setError(explain(e));
    }
  }, []);

  useEffect(() => {
    void refresh(false);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh(true);
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [refresh]);

  const sections = useMemo(() => catalog?.sections || [], [catalog]);
  const courses = useMemo(() => catalog?.courses || [], [catalog]);

  const activeElectiveTrack = useMemo(() => {
    const passed = courses.find((c) => c.passed && c.elective_track);
    if (passed) return passed.elective_track;
    const selecting = courses.find((c) => selected[c.id] && c.elective_track);
    return selecting?.elective_track || null;
  }, [courses, selected]);

  const available = useMemo(
    () => courses.filter((c) => !c.passed && c.eligible),
    [courses],
  );

  const picked = useMemo(
    () =>
      Object.entries(selected)
        .filter(([, id]) => !!id)
        .map(([cidStr, id]) => {
          const cid = Number(cidStr);
          const sec = sections.find((x) => x.id === id);
          const course = courses.find(
            (x) => x.id === cid || x.id === sec?.course_id,
          );
          return {
            id,
            course_id: cid,
            course_name: course?.name || sec?.course_name || "Curso",
            section: sec
              ? `Sección ${sec.section}`
              : "Pre-selección por curso",
            teacher: sec ? sec.teacher : "Docente por asignar",
            credits: course?.credits || 0,
            is_section: !!sec,
          };
        }),
    [selected, sections, courses],
  );

  const credits = picked.reduce((a, s) => a + (s.credits || 0), 0);

  const conflicts = useMemo(
    () =>
      picked
        .filter((x) => x.is_section)
        .map((s) => sections.find((sec) => sec.id === s.id)!)
        .filter(Boolean)
        .flatMap((a, i, arr) =>
          arr
            .slice(i + 1)
            .filter((b) => overlap(a, b))
            .map(
              (b) =>
                `${a.course_name} (${a.section}) y ${b.course_name} (${b.section})`,
            ),
        ),
    [picked, sections],
  );

  const annualStartCycle = useMemo(() => {
    const pending = courses.filter((c) => !c.passed);
    if (!pending.length) return 1;
    const mandatory = pending.filter((c) => !c.elective_track);
    const firstPending = mandatory.length
      ? mandatory[0].semester || 1
      : pending[0].semester || 1;
    return Math.floor((firstPending - 1) / 2) * 2 + 1;
  }, [courses]);

  const prerequisites = (c: Course) =>
    c.prerequisites.filter((p) => {
      const pCourse = courses.find((x) => x.id === p.id);
      if (!pCourse || pCourse.passed) return false;
      return pCourse.semester === null || pCourse.semester < annualStartCycle;
    });

  async function action(kind: "pre" | "enroll") {
    setBusy(true);
    setError("");
    try {
      if (!picked.length)
        throw Error("Selecciona al menos un curso o sección.");
      if (kind === "enroll" && conflicts.length)
        throw Error("Hay cruces de horario en la selección.");
      if (kind === "pre") {
        const section_ids = picked.filter((p) => p.is_section).map((p) => p.id);
        const course_ids = picked.map((p) => p.course_id);
        await api("/preselection/", "POST", { section_ids, course_ids });
        inform(
          "Prematrícula guardada. Tus preferencias ayudan a estimar la demanda y no ocupan vacantes.",
        );
      } else {
        const confirmed = await api<{ id: number }>("/enrollments/", "POST", {
          section_ids: picked.map((s) => s.id),
        });
        inform(
          "Matrícula confirmada. La constancia PDF se descargará ahora y seguirá disponible en Inicio.",
        );
        await refresh();
        await reloadMe();
        try {
          await downloadReceipt(confirmed.id, catalog!.period.code);
        } catch {
          setError(
            "Tu matrícula quedó confirmada. Puedes volver a descargar el PDF desde Inicio.",
          );
        }
        return;
      }
      await refresh();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  if (error && !catalog) return <div className="alert error">{error}</div>;
  if (!catalog)
    return (
      <div className="center">
        <div className="spinner" /> Cargando información...
      </div>
    );

  if (page === "inicio")
    return (
      <>
        <div className="page-head">
          <span className="eyebrow">TU ESPACIO ACADÉMICO</span>
          <h1>Hola, {me.name.split(" ")[0]}</h1>
          <p>Organiza tu siguiente paso en Ingeniería de Sistemas.</p>
        </div>
        <div className="stat-grid">
          <Stat
            label="PERÍODO ACTUAL"
            value={catalog.period.code}
            note={
              catalog.period.status === "pre"
                ? "Prematrícula abierta"
                : catalog.period.status === "enroll"
                  ? "Matrícula abierta"
                  : "Consulta disponible"
            }
            icon={<CalendarDays />}
          />
          <Stat
            label="CURSOS APROBADOS"
            value={String(courses.filter((c) => c.passed).length)}
            note={`de ${courses.length} cursos en el plan`}
            icon={<BookOpen />}
          />
          <Stat
            label="CRÉDITOS APROBADOS"
            value={String(
              courses
                .filter((c) => c.passed)
                .reduce((a, c) => a + (c.credits || 0), 0),
            )}
            note="Según notas registradas"
            icon={<GraduationCap />}
          />
        </div>
        <div className="columns">
          <div className="panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">ESTADO ACTUAL</span>
                <h2>Tu matrícula</h2>
              </div>
              <ClipboardList size={23} />
            </div>
            {enrollments.length ? (
              enrollments.map((e) => (
                <div className="enrollment-card" key={e.id}>
                  <div>
                    <strong>Período {e.period}</strong>
                    <p>
                      {e.sections.length} cursos · Confirmada el{" "}
                      {fmt(e.confirmed_at)}
                    </p>
                  </div>
                  <button
                    className="btn outline"
                    onClick={() =>
                      downloadReceipt(e.id, e.period).catch((x) =>
                        setError(explain(x)),
                      )
                    }
                  >
                    <Download size={16} /> Constancia PDF
                  </button>
                </div>
              ))
            ) : (
              <div className="empty">
                <CalendarDays size={35} />
                <strong>Aún no hay matrícula confirmada</strong>
                <p>Explora los cursos disponibles y prepara tu horario.</p>
                <button
                  className="btn primary"
                  onClick={() =>
                    document
                      .querySelector<HTMLButtonElement>(
                        ".sidebar nav button:nth-child(2)",
                      )
                      ?.click()
                  }
                >
                  Explorar matrícula →
                </button>
              </div>
            )}
          </div>
          <div className="panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">PLANIFICA CON TIEMPO</span>
                <h2>Prematrícula</h2>
              </div>
              <BarChart3 size={23} />
            </div>
            <div className="info-box">
              <strong>{pre.length} preferencias registradas</strong>
              <p>
                Ayudan a estimar cuántas secciones abrir. No reservan vacantes
                ni sustituyen la matrícula.
              </p>
            </div>
            <div className="small-caption">CÓDIGO DE ALUMNO</div>
            <div className="key-value">{me.student_code}</div>
            <div className="small-caption">PLAN DE ESTUDIOS</div>
            <div className="key-value">{me.plan}</div>
          </div>
        </div>
        {enrollments.length > 0 && (
          <Timetable sections={enrollments[0].sections} />
        )}
        {error && <div className="alert error">{error}</div>}
      </>
    );

  if (
    page === "matricula" &&
    convalidation &&
    convalidation.active &&
    !convalidation.done
  ) {
    return (
      <div
        className="center"
        style={{ padding: "40px 20px", alignItems: "flex-start" }}
      >
        <div
          className="panel"
          style={{
            maxWidth: "800px",
            margin: "0 auto",
            textAlign: "left",
            width: "100%",
          }}
        >
          <span className="eyebrow" style={{ color: "#d32f2f" }}>
            ACCIÓN REQUERIDA
          </span>
          <h1 style={{ marginTop: "0.5rem" }}>
            Proceso de Convalidación Pendiente
          </h1>
          <p style={{ marginBottom: "2rem" }}>
            El administrador ha activado tu proceso de convalidación automática
            de cursos (Malla 2010 &#10140; Malla 2019). Por favor revisa la
            siguiente tabla de equivalencias y confirma para poder continuar con
            tu matrícula regular.
          </p>

          <h3 style={{ marginBottom: "1rem" }}>
            Cursos Convalidados Exactos (1 a 1)
          </h3>
          <table
            className="table"
            style={{ width: "100%", marginBottom: "2rem" }}
          >
            <thead>
              <tr>
                <th>Curso Aprobado (2010)</th>
                <th>Nota</th>
                <th>Equivalencia (2019)</th>
              </tr>
            </thead>
            <tbody>
              {(convalidation.matches || []).map((m, i) => (
                <tr key={i}>
                  <td>
                    {m.old_code} - {m.old_name}
                  </td>
                  <td>
                    <Badge kind="good">{m.old_grade}</Badge>
                  </td>
                  <td>
                    <strong>
                      {m.new_code} - {m.new_name}
                    </strong>
                  </td>
                </tr>
              ))}
              {(!convalidation.matches ||
                convalidation.matches.length === 0) && (
                <tr>
                  <td
                    colSpan={3}
                    style={{ textAlign: "center", padding: "2rem" }}
                  >
                    No tienes cursos exactos aprobados para convalidar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <h3 style={{ marginBottom: "1rem" }}>Sin equivalencia exacta</h3>
          <p
            style={{
              fontSize: "0.9rem",
              color: "#666",
              marginBottom: "1rem",
            }}
          >
            Estos cursos no tienen un par exacto en la Malla 2019 y se
            mantendrán en tu historial sin convalidar.
          </p>
          <table
            className="table"
            style={{ width: "100%", marginBottom: "2rem" }}
          >
            <thead>
              <tr>
                <th>Curso Aprobado (2010)</th>
                <th>Nota</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {(convalidation.unmatched || []).map((m, i) => (
                <tr key={i}>
                  <td>
                    {m.old_code} - {m.old_name}
                  </td>
                  <td>
                    <Badge kind="good">{m.old_grade}</Badge>
                  </td>
                  <td>
                    <Badge kind="neutral">Histórico</Badge>
                  </td>
                </tr>
              ))}
              {(!convalidation.unmatched ||
                convalidation.unmatched.length === 0) && (
                <tr>
                  <td
                    colSpan={3}
                    style={{ textAlign: "center", padding: "2rem" }}
                  >
                    No hay cursos sin equivalencia.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div
            style={{
              borderTop: "1px solid #eee",
              paddingTop: "2rem",
              display: "flex",
              justifyContent: "flex-end",
              gap: "1rem",
            }}
          >
            <button
              disabled={busy}
              className="btn primary"
              onClick={async () => {
                if (
                  window.confirm(
                    "¿Estás seguro de aceptar esta convalidación y migrar a la Malla 2019?",
                  )
                ) {
                  setBusy(true);
                  setError("");
                  try {
                    await api("/me/convalidation/", "POST");
                    inform(
                      "Convalidación exitosa y migración a Malla 2019 completada.",
                    );
                    await Promise.all([reloadMe(), refresh(false)]);
                  } catch (e: unknown) {
                    setError(explain(e));
                  } finally {
                    setBusy(false);
                  }
                }
              }}
            >
              {busy ? "Procesando..." : "Confirmar y Migrar a Malla 2019"}
            </button>
          </div>
          {error && (
            <div className="alert error" style={{ marginTop: "1rem" }}>
              {error}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (page === "matricula")
    return (
      <>
        {me.plan_active === false && (
          <div className="alert error" style={{ marginBottom: "2rem" }}>
            <strong>Acceso Restringido:</strong> Tu plan de estudios actual
            (Malla 2010) se encuentra inactivo. No puedes participar en el
            proceso de matrícula hasta que realices tu proceso de convalidación
            de cursos hacia el plan vigente.
          </div>
        )}
        <div
          className={`page-head ${me.plan_active === false ? "disabled-plan" : ""}`}
        >
          <span className="eyebrow">AÑO ACADÉMICO {catalog.period.code}</span>
          <h1>Planifica tu matrícula</h1>
          <p>
            Compara secciones, docentes, vacantes y horarios antes de enviar tu
            elección.
          </p>
        </div>
        <div className="phase">
          <div className="phase-icon">
            <Clock3 size={20} />
          </div>
          <div>
            <strong>
              {catalog.period.status === "pre"
                ? "Etapa de prematrícula"
                : catalog.period.status === "enroll"
                  ? "Etapa de matrícula"
                  : "Período cerrado"}
            </strong>
            <span>
              {catalog.period.status === "pre"
                ? "Guarda tus preferencias para la planificación de salones. Aún no se reservan vacantes."
                : catalog.period.status === "enroll"
                  ? "Confirma tu elección para reservar las vacantes disponibles."
                  : "El administrador habilitará el siguiente proceso."}
            </span>
          </div>
          <Badge kind={catalog.period.status === "enroll" ? "good" : "blue"}>
            {catalog.period.code}
          </Badge>
        </div>
        {catalog.period.status !== "pre" &&
        catalog.period.status !== "enroll" ? (
          <div
            className="panel"
            style={{ textAlign: "center", padding: "3rem 2rem", marginTop: "1.5rem" }}
          >
            <Lock size={44} style={{ color: "#c62828", marginBottom: "1rem" }} />
            <h2>Proceso de Matrícula No Disponible</h2>
            <p
              style={{
                maxWidth: "520px",
                margin: "0.5rem auto 1.5rem",
                color: "#666",
              }}
            >
              Actualmente el período académico{" "}
              <strong>{catalog.period.code}</strong> se encuentra cerrado. No hay
              cursos ni secciones habilitadas para selección en este momento.
            </p>
          </div>
        ) : (
          <>
            <div className="search">
              <Search size={18} />
              <input
                placeholder="Buscar curso o código..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
            <div className="enrollment-layout">
              <div className="course-list">
                {available
                  .filter((c) =>
                    `${c.name} ${c.code}`
                      .toLocaleLowerCase()
                      .includes(filter.toLocaleLowerCase()),
                  )
                  .map((c) => {
                    const opts = sections.filter((s) => s.course_id === c.id);
                    const missing = prerequisites(c);
                    const blockedTrack =
                      c.elective_track &&
                      activeElectiveTrack &&
                      c.elective_track !== activeElectiveTrack;
                    return (
                      <div className="course-card" key={c.id}>
                        <div className="course-heading">
                          <div>
                            <span className="code">
                              CICLO MALLA {c.semester} · OFERTA{" "}
                              {Array.from(
                                new Set(opts.map((s) => s.cycle)),
                              ).join(", ")}{" "}
                              · CÓDIGO MALLA {c.code}
                            </span>
                            <h3>{c.name}</h3>
                            <div className="course-meta">
                              <span>{c.credits ?? "?"} créditos</span>
                              <span>
                                Teoría: {c.theory_hours ?? "por validar"} h
                                académicas
                              </span>
                              <span>
                                Práctica: {c.practice_hours ?? "por validar"} h
                                académicas
                              </span>
                            </div>
                          </div>
                          {blockedTrack ? (
                            <Badge kind="warn">Otra mención</Badge>
                          ) : missing.length ? (
                            <Badge kind="warn">Requisito pendiente</Badge>
                          ) : (
                            <Badge kind="good">Disponible</Badge>
                          )}
                        </div>
                        {missing.length > 0 && (
                          <p className="prereq">
                            Requisitos: {missing.map((x) => x.name).join(", ")}
                          </p>
                        )}
                        <div className="options">
                          {opts.map((s) => (
                            <button
                              className={`option ${selected[c.id] === s.id ? "chosen" : ""}`}
                              key={s.id}
                              onClick={() =>
                                setSelected((old) => ({
                                  ...old,
                                  [c.id]: old[c.id] === s.id ? 0 : s.id,
                                }))
                              }
                              disabled={
                                c.passed ||
                                !!missing.length ||
                                !!blockedTrack ||
                                (catalog.period.status === "enroll" &&
                                  s.available === 0)
                              }
                            >
                              <span className="option-radio">
                                {selected[c.id] === s.id ? "✓" : ""}
                              </span>
                              <span className="option-body">
                                <strong>
                                  Sección {s.section}{" "}
                                  <small>· Salón {s.classroom}</small>
                                </strong>
                                <span>{s.teacher}</span>
                                <span className="meet">
                                  {s.meetings
                                    .map(
                                      (m) => `${m.day_name} ${m.start}–${m.end}`,
                                    )
                                    .join(" · ")}
                                </span>
                                <span className="minute">
                                  {s.scheduled_minutes} min programados/semana ·
                                  Cód. {s.official_code || "pendiente"}
                                </span>
                              </span>
                              <Badge
                                kind={s.available === 0 ? "warn" : "neutral"}
                              >
                                {s.available}/{s.capacity} vacantes
                              </Badge>
                            </button>
                          ))}
                          {opts.length === 0 &&
                            catalog.period.status === "pre" && (
                              <button
                                className={`option ${selected[c.id] ? "chosen" : ""}`}
                                onClick={() =>
                                  setSelected((old) => ({
                                    ...old,
                                    [c.id]: old[c.id] ? 0 : c.id,
                                  }))
                                }
                                disabled={
                                  c.passed ||
                                  !!missing.length ||
                                  !!blockedTrack
                                }
                              >
                                <span className="option-radio">
                                  {selected[c.id] ? "✓" : ""}
                                </span>
                                <span className="option-body">
                                  <strong>
                                    Preseleccionar curso para estimar demanda
                                  </strong>
                                  <span>
                                    Aún no hay secciones creadas; tu voto
                                    servirá para aperturar vacantes.
                                  </span>
                                </span>
                                <Badge kind="blue">Prematrícula</Badge>
                              </button>
                            )}
                          {opts.length === 0 &&
                            catalog.period.status !== "pre" && (
                              <div
                                className="info-box"
                                style={{ margin: "8px 0", fontSize: "0.9rem" }}
                              >
                                <strong>
                                  Sin secciones en la oferta actual:
                                </strong>{" "}
                                Este curso pertenece a tu plan y cumples los
                                requisitos, pero el administrador aún no ha
                                asignado secciones de clase para este período.
                              </div>
                            )}
                        </div>
                        {opts.length < 2 &&
                          catalog.period.status !== "pre" && (
                            <div className="small-warning">
                              Por ahora hay una opción en el archivo recibido.
                              El administrador puede abrir otra sección.
                            </div>
                          )}
                      </div>
                    );
                  })}
                {!available.length && (
                  <div className="empty">
                    No hay secciones publicadas para este período.
                  </div>
                )}
              </div>
              <div className="selection">
                <div className="panel sticky">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span className="eyebrow">TU SELECCIÓN</span>
                    {picked.length > 0 && (
                      <button
                        className="text-button"
                        style={{
                          fontSize: "0.8rem",
                          color: "#d32f2f",
                          cursor: "pointer",
                          padding: 0,
                        }}
                        onClick={() => setSelected({})}
                      >
                        Limpiar selección
                      </button>
                    )}
                  </div>
                  <h2>Horario elegido</h2>
                  <p className="muted">
                    {picked.length} cursos · {credits} /{" "}
                    {catalog.period.max_credits} créditos
                  </p>
                  {picked.length ? (
                    picked.map((s) => (
                      <div className="picked" key={s.id}>
                        <strong>{s.course_name}</strong>
                        <span>
                          {s.section} · {s.teacher}
                        </span>
                        <button
                          aria-label="Quitar sección"
                          onClick={() =>
                            setSelected((old) => ({
                              ...old,
                              [s.course_id]: 0,
                            }))
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="selection-empty">
                      Selecciona una sección de cada curso para verla aquí.
                    </p>
                  )}
                  {conflicts.length > 0 && (
                    <div className="alert error">
                      Cruce: {conflicts.join("; ")}
                    </div>
                  )}
                  {credits > catalog.period.max_credits && (
                    <div className="alert error">
                      Se excede el límite de créditos.
                    </div>
                  )}
                  {error && <div className="alert error">{error}</div>}
                  {catalog.period.status === "pre" && (
                    <button
                      className="btn primary wide"
                      disabled={busy || !picked.length}
                      onClick={() => void action("pre")}
                    >
                      {busy ? "Guardando..." : "Guardar prematrícula →"}
                    </button>
                  )}
                  {catalog.period.status === "enroll" && (
                    <button
                      className="btn primary wide"
                      disabled={
                        busy ||
                        !picked.length ||
                        !!conflicts.length ||
                        credits > catalog.period.max_credits ||
                        !!enrollments.find(
                          (x) => x.period === catalog.period.code,
                        )
                      }
                      onClick={() => void action("enroll")}
                    >
                      {busy ? "Confirmando..." : "Confirmar matrícula →"}
                    </button>
                  )}
                  <p className="hint">
                    La selección del navegador se guarda en el servidor solo al
                    pulsar el botón.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </>
    );

  if (page === "historial")
    return (
      <>
        <div className="page-head">
          <span className="eyebrow">TU TRAYECTORIA</span>
          <h1>Notas e historial académico</h1>
          <p>
            Resultados registrados por período, con sus créditos y condición de
            aprobación.
          </p>
        </div>
        <div
          className="historial-list"
          style={{ display: "flex", flexDirection: "column", gap: "15px" }}
        >
          {grades.length > 0 &&
            (() => {
              const semesters = Array.from(
                new Set(grades.map((g) => g.semester)),
              ).sort((a, b) => a - b);
              const activeSem = selectedSemester || Math.max(...semesters);
              const semGrades = grades.filter((g) => g.semester === activeSem);
              return (
                <>
                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      overflowX: "auto",
                      paddingBottom: "10px",
                    }}
                  >
                    {semesters.map((sem) => (
                      <button
                        key={sem}
                        className={`btn ${activeSem === sem ? "primary" : "outline"}`}
                        onClick={() => setSelectedSemester(sem)}
                        style={{ borderRadius: "20px", whiteSpace: "nowrap" }}
                      >
                        Ciclo {sem}
                      </button>
                    ))}
                  </div>
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Código malla</th>
                          <th>Curso</th>
                          <th>Período</th>
                          <th>Créditos</th>
                          <th>Nota final</th>
                          <th>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {semGrades.map((g, i) => (
                          <tr key={i}>
                            <td className="code">{g.code}</td>
                            <td>
                              <strong>{g.course}</strong>
                            </td>
                            <td>
                              {g.period === "HISTORICO"
                                ? `Ciclo ${["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][g.semester - 1] || g.semester}`
                                : g.period}
                            </td>
                            <td>{g.credits ?? "—"}</td>
                            <td>
                              <strong>{g.score.toFixed(1)}</strong>
                            </td>
                            <td>
                              <Badge kind={g.passed ? "good" : "warn"}>
                                {g.passed ? "Aprobado" : "No aprobado"}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          {!grades.length && (
            <div className="empty panel">Todavía no hay notas registradas.</div>
          )}
        </div>
      </>
    );

  return (
    <>
      <div className="page-head">
        <span className="eyebrow">PLAN DE ESTUDIOS</span>
        <h1>Mi malla curricular</h1>
        <p>Consulta asignaturas, créditos y prerrequisitos de tu plan.</p>
      </div>

      {me.plan_active === false && (
        <div className="alert error">
          <strong>Malla Inactiva:</strong> Tu plan de estudios ya no se
          encuentra vigente. Por favor, realiza el proceso de convalidación para
          reactivar tu matrícula.
        </div>
      )}

      <div
        className={`semester-grid ${me.plan_active === false ? "disabled-plan" : ""}`}
      >
        {Array.from(new Set(courses.map((c) => c.semester))).map((sem) => (
          <section className="panel semester" key={sem}>
            <div className="semester-top">
              <span className="eyebrow">CICLO {sem}</span>
              <strong>
                {courses
                  .filter((c) => c.semester === sem)
                  .reduce((a, c) => a + (c.credits || 0), 0)}{" "}
                créditos conocidos
              </strong>
            </div>
            {courses
              .filter((c) => c.semester === sem)
              .map((c) => (
                <div className="semester-course" key={c.id}>
                  <div>
                    <span className="code">{c.code}</span>
                    <strong>{c.name}</strong>
                    {c.prerequisites.length > 0 && (
                      <small>
                        Requiere {c.prerequisites.map((p) => p.code).join(", ")}
                      </small>
                    )}
                  </div>
                  {c.passed ? (
                    <span className="check">✓</span>
                  ) : (
                    <span className="pending">○</span>
                  )}
                </div>
              ))}
          </section>
        ))}
      </div>
    </>
  );
}
