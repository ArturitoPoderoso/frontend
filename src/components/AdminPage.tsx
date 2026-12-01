import { useEffect, useState } from "react";
import { AlertCircle, BookOpen, CalendarDays, Users } from "lucide-react";

import { api, type AdminData, type Demand } from "../api";
import { Badge, Stat } from "./Shared";
import { days, explain, type Page } from "../utils";

export default function AdminPage({
  page,
  inform,
  reloadMe,
}: {
  page: Page;
  inform: (s: string) => void;
  reloadMe: () => Promise<unknown>;
}) {
  const [data, setData] = useState<AdminData | null>(null);
  const [demand, setDemand] = useState<Demand | null>(null);
  const [audit, setAudit] = useState<
    {
      actor: string;
      action: string;
      target: string;
      created_at: string;
      detail: unknown;
    }[]
  >([]);
  const [error, setError] = useState("");
  const [sectionSearch, setSectionSearch] = useState("");
  const [ofertaPeriod, setOfertaPeriod] = useState("");
  const [link, setLink] = useState<Record<number, number>>({});

  async function refresh() {
    try {
      const d = await api<AdminData>("/admin/data/");
      setData(d);
      const [dm, logs] = await Promise.all([
        api<Demand>("/admin/demand/").catch(() => null),
        api<typeof audit>("/admin/audit/"),
      ]);
      setDemand(dm);
      setAudit(logs);
      if (!ofertaPeriod) {
        const current = d.periods.find((p) => p.is_current);
        if (current) setOfertaPeriod(current.code);
      }
    } catch (e) {
      setError(explain(e));
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (page === "auditoria") {
      api<typeof audit>("/admin/audit/")
        .then(setAudit)
        .catch(() => {});
    }
  }, [page]);

  async function submit(
    path: string,
    method: string,
    body: unknown,
    success: string,
  ) {
    setError("");
    try {
      const res = await api<{
        ok?: boolean;
        section?: AdminData["sections"][number];
      }>(path, method, body);
      inform(success);

      if (
        method === "PATCH" &&
        path.startsWith("/admin/sections/") &&
        res?.section
      ) {
        const updated = res.section;
        setData((old) =>
          old
            ? {
                ...old,
                sections: old.sections.map((s) =>
                  s.id === updated.id ? updated : s,
                ),
              }
            : old,
        );
        return;
      }

      if (
        method === "PATCH" &&
        path.startsWith("/admin/students/") &&
        body &&
        typeof body === "object"
      ) {
        const idMatch = path.match(/\/admin\/students\/(\d+)\//);
        const sid = idMatch ? Number(idMatch[1]) : 0;
        const patchBody = body as Record<string, unknown>;
        if (sid) {
          setData((old) =>
            old
              ? {
                  ...old,
                  students: old.students.map((st) => {
                    if (st.id !== sid) return st;
                    return {
                      ...st,
                      full_name:
                        typeof patchBody.full_name === "string"
                          ? patchBody.full_name
                          : st.full_name,
                      email:
                        typeof patchBody.email === "string"
                          ? patchBody.email
                          : st.email,
                      active:
                        typeof patchBody.active === "boolean"
                          ? patchBody.active
                          : typeof patchBody.temporary_password === "string"
                            ? true
                            : patchBody.enable_activation === true
                              ? false
                              : st.active,
                      activation_pending:
                        patchBody.enable_activation === true
                          ? true
                          : typeof patchBody.temporary_password === "string"
                            ? false
                            : st.activation_pending,
                    };
                  }),
                }
              : old,
          );
          return;
        }
      }

      if (
        method === "PATCH" &&
        path.startsWith("/admin/periods/") &&
        body &&
        typeof body === "object"
      ) {
        const idMatch = path.match(/\/admin\/periods\/(\d+)\//);
        const pid = idMatch ? Number(idMatch[1]) : 0;
        const patchBody = body as Record<string, unknown>;
        setData((old) => {
          if (!old) return old;
          const target = old.periods.find((p) => p.id === pid);
          const year = target?.code.slice(0, 4);
          return {
            ...old,
            periods: old.periods.map((p) =>
              year && p.code.startsWith(year)
                ? {
                    ...p,
                    status:
                      typeof patchBody.status === "string"
                        ? patchBody.status
                        : p.status,
                    convalidation_active:
                      typeof patchBody.convalidation_active === "boolean"
                        ? patchBody.convalidation_active
                        : p.convalidation_active,
                  }
                : p,
            ),
          };
        });
        await reloadMe();
        return;
      }

      if (method === "POST" && path === "/admin/grades/") {
        return;
      }

      if (method === "POST" && path === "/admin/sections/") {
        const d = await api<AdminData>("/admin/data/");
        setData(d);
        return;
      }

      await refresh();
      await reloadMe();
    } catch (e) {
      setError(explain(e));
    }
  }

  if (!data)
    return error ? (
      <div className="alert error">{error}</div>
    ) : (
      <div className="center">
        <div className="spinner" /> Cargando administración...
      </div>
    );

  const current = data.periods.find((p) => p.is_current);

  return (
    <>
      <div className="page-head">
        <span className="eyebrow">GESTIÓN FIIS</span>
        <h1>
          {(
            {
              inicio: "Panel de administración",
              admin: "Configuración académica",
              oferta: "Oferta académica",
              demanda: "Demanda de prematrícula",
              alumnos: "Alumnos y notas",
              auditoria: "Registro de auditoría",
            } as Record<string, string>
          )[page] || "Administración"}
        </h1>
        <p>
          Gestiona la oferta, el plan curricular y las etapas de matrícula de
          Ingeniería de Sistemas.
        </p>
      </div>
      {error && (
        <div className="alert error">
          <AlertCircle size={17} />
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}
      {page === "inicio" && (
        <>
          <div className="stat-grid">
            <Stat
              label="PERÍODO ACTUAL"
              value={current?.code || "—"}
              note={`Estado: ${current?.status || "sin configurar"}`}
              icon={<CalendarDays />}
            />
            <Stat
              label="ESTUDIANTES"
              value={String(data.students.length)}
              note="Registrados en el sistema"
              icon={<Users />}
            />
            <Stat
              label="SECCIONES PUBLICADAS"
              value={String(
                data.sections.filter(
                  (s) => s.period === current?.code && s.published,
                ).length,
              )}
              note="Oferta del período actual"
              icon={<BookOpen />}
            />
          </div>
          <div className="columns">
            <div className="panel">
              <span className="eyebrow">ESTADO MATRÍCULA</span>
              <h2>Alumnos matriculados</h2>
              <p>
                Total de alumnos que han concretado su matrícula en{" "}
                {current?.code || "el año actual"}.
              </p>
              <div className="big-metric">
                {data.enrolled_students_count ?? 0}
                <span> alumnos matriculados</span>
              </div>
            </div>
            <div className="panel">
              <span className="eyebrow">DATOS ACADÉMICOS</span>
              <h2>Revisión de importación</h2>
              <p>
                Revisa créditos y equivalencias antes de publicar las secciones
                pendientes.
              </p>
              <div className="big-metric">
                {data.sections.filter((s) => s.review_required).length}
                <span> secciones por revisar</span>
              </div>
            </div>
          </div>
        </>
      )}
      {page === "admin" &&
        (() => {
          const currentPeriod = data.periods.find((p) => p.is_current);

          const updatePhases = async (
            newState: "PRE_ENROLL" | "ENROLL" | "DRAFT",
          ) => {
            const status =
              newState === "PRE_ENROLL"
                ? "pre"
                : newState === "ENROLL"
                  ? "enroll"
                  : "draft";
            if (currentPeriod) {
              await submit(
                `/admin/periods/${currentPeriod.id}/`,
                "PATCH",
                { status },
                `Fase actualizada a ${newState} correctamente`,
              );
            }
          };

          const currentPhaseName =
            currentPeriod?.status === "pre"
              ? "Fase 1: Pre-Matrícula"
              : currentPeriod?.status === "enroll"
                ? "Fase 2: Matrícula Oficial"
                : "Borrador (Inactivo)";

          return (
            <div className="panel spaced">
              <span className="eyebrow">CENTRO DE CONTROL DE MATRÍCULA</span>
              <h2>Apertura del Período Actual ({currentPeriod?.code})</h2>
              <p>
                Desde aquí podrás habilitar la fase previa de revisión de
                horarios y la matrícula oficial para el ciclo actual.
              </p>
              <div
                style={{
                  marginTop: "15px",
                  padding: "15px",
                  background: "var(--surface-hover)",
                  borderRadius: "8px",
                  border: "1px solid var(--border)",
                  fontWeight: "bold",
                  fontSize: "1.2rem",
                }}
              >
                Estado Actual:{" "}
                <span
                  style={{
                    color:
                      currentPeriod?.status === "draft"
                        ? "var(--text-soft)"
                        : "var(--primary)",
                  }}
                >
                  {currentPhaseName}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "20px",
                  marginTop: "20px",
                  flexWrap: "wrap",
                }}
              >
                <div
                  className="panel"
                  style={{
                    flex: 1,
                    minWidth: "300px",
                    border:
                      currentPeriod?.status === "draft"
                        ? "2px solid var(--border)"
                        : "1px solid var(--border)",
                    background: "var(--surface)",
                  }}
                >
                  <h3>Fase 0: Migración y Convalidación</h3>
                  <p style={{ marginBottom: "15px", color: "var(--text-soft)" }}>
                    Activa el proceso de convalidación obligatoria para los
                    alumnos rezagados de la Malla 2010.
                  </p>
                  {currentPeriod && (
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        fontWeight: "bold",
                        cursor: "pointer",
                        padding: "10px",
                        background: "var(--surface-hover)",
                        borderRadius: "8px",
                      }}
                    >
                      <input
                        type="checkbox"
                        style={{
                          width: "18px",
                          height: "18px",
                          cursor: "pointer",
                        }}
                        checked={currentPeriod.convalidation_active || false}
                        onChange={(e) =>
                          void submit(
                            `/admin/periods/${currentPeriod.id}/`,
                            "PATCH",
                            { convalidation_active: e.target.checked },
                            "Convalidación " +
                              (e.target.checked ? "activada" : "desactivada"),
                          )
                        }
                      />
                      Habilitar Convalidación 2010
                    </label>
                  )}
                </div>

                <div
                  className="panel"
                  style={{
                    flex: 1,
                    minWidth: "300px",
                    border:
                      currentPeriod?.status === "pre"
                        ? "2px solid var(--primary)"
                        : "1px solid var(--border)",
                    background: "var(--surface)",
                  }}
                >
                  <h3>Fase 1: Pre-Matrícula</h3>
                  <p style={{ marginBottom: "15px", color: "var(--text-soft)" }}>
                    Habilita la vista de cursos y horarios. Los alumnos podrán
                    armar su horario sin poder matricularse aún.
                  </p>
                  <button
                    className={`btn ${currentPeriod?.status === "pre" ? "outline" : "primary"}`}
                    onClick={() => {
                      if (currentPeriod?.status === "pre") {
                        void updatePhases("DRAFT");
                      } else {
                        void updatePhases("PRE_ENROLL");
                      }
                    }}
                  >
                    {currentPeriod?.status === "pre"
                      ? "✅ Pre-Matrícula Activa (Click para Desactivar)"
                      : "Activar Pre-Matrícula"}
                  </button>
                </div>

                <div
                  className="panel"
                  style={{
                    flex: 1,
                    minWidth: "300px",
                    border:
                      currentPeriod?.status === "enroll"
                        ? "2px solid var(--primary)"
                        : "1px solid var(--border)",
                    background: "var(--surface)",
                  }}
                >
                  <h3>Fase 2: Matrícula Oficial</h3>
                  <p style={{ marginBottom: "15px", color: "var(--text-soft)" }}>
                    Abre la matrícula oficial. Los alumnos podrán confirmar su
                    selección según su orden de mérito.
                  </p>
                  <button
                    className={`btn ${currentPeriod?.status === "enroll" ? "outline" : "primary"}`}
                    onClick={() => {
                      if (currentPeriod?.status === "enroll") {
                        void updatePhases("DRAFT");
                      } else {
                        void updatePhases("ENROLL");
                      }
                    }}
                  >
                    {currentPeriod?.status === "enroll"
                      ? "✅ Matrícula Activa (Click para Cerrar)"
                      : "Activar Matrícula Oficial"}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      {page === "oferta" && (
        <>
          <div className="panel spaced">
            <span className="eyebrow">PROGRAMACIÓN</span>
            <h2>Abrir una nueva sección</h2>
            <p>
              Agrega una alternativa de profesor, horario y salón para un curso.
            </p>
            <NewSection data={data} submit={submit} />
          </div>
          <div className="panel">
            <div className="row-between">
              <div>
                <span className="eyebrow">SECCIONES CARGADAS</span>
                <h2>Oferta y equivalencias</h2>
                <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                  {data.periods.map((p) => (
                    <button
                      key={p.code}
                      className={
                        ofertaPeriod === p.code ? "btn primary" : "btn"
                      }
                      onClick={() => setOfertaPeriod(p.code)}
                    >
                      {p.code}
                    </button>
                  ))}
                </div>
              </div>
              <input
                className="search-short"
                placeholder="Buscar curso, docente..."
                value={sectionSearch}
                onChange={(e) => setSectionSearch(e.target.value)}
              />
            </div>
            <div className="table-wrap inner">
              <table>
                <thead>
                  <tr>
                    <th>Curso y período</th>
                    <th>Sección / salón</th>
                    <th>Docente y sesiones</th>
                    <th>Vacantes</th>
                    <th>Estado / acción</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sections
                    .filter((s) => s.period === ofertaPeriod)
                    .filter((s) =>
                      `${s.course_name} ${s.teacher} ${s.period}`
                        .toLowerCase()
                        .includes(sectionSearch.toLowerCase()),
                    )
                    .slice(0, 80)
                    .map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.course_name}</strong>
                          <small>
                            {s.period} · {s.official_code || "Código pendiente"}
                          </small>
                        </td>
                        <td>
                          {s.section} / {s.classroom}
                        </td>
                        <td>
                          <select
                            aria-label={`Docente de ${s.course_name}`}
                            value={s.teacher_id || ""}
                            onChange={(e) =>
                              void submit(
                                `/admin/sections/${s.id}/`,
                                "PATCH",
                                { teacher_id: Number(e.target.value) },
                                "Docente asignado; el horario fue validado",
                              )
                            }
                          >
                            <option value="" disabled>
                              Asignar docente...
                            </option>
                            {data.teachers
                              .filter((t) => t.active)
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                          </select>
                          <small>
                            {s.meetings
                              .map((m) => `${m.day_name} ${m.start}-${m.end}`)
                              .join(" · ")}
                          </small>
                        </td>
                        <td>
                          {s.available}/{s.capacity}
                          <div className="capacity-edit">
                            <input
                              type="number"
                              min="1"
                              defaultValue={s.capacity}
                              id={`capacity-${s.id}`}
                            />
                            <button
                              onClick={() =>
                                void submit(
                                  `/admin/sections/${s.id}/`,
                                  "PATCH",
                                  {
                                    capacity: Number(
                                      (
                                        document.getElementById(
                                          `capacity-${s.id}`,
                                        ) as HTMLInputElement
                                      ).value,
                                    ),
                                  },
                                  "Vacantes actualizadas",
                                )
                              }
                            >
                              Guardar
                            </button>
                          </div>
                        </td>
                        <td>
                          {s.review_required ? (
                            <>
                              <Badge kind="warn">Revisar vínculo</Badge>
                              <div className="inline-edit">
                                <select
                                  value={link[s.id] || ""}
                                  onChange={(e) =>
                                    setLink({
                                      ...link,
                                      [s.id]: Number(e.target.value),
                                    })
                                  }
                                >
                                  <option value="">Vincular curso...</option>
                                  {data.courses
                                    .filter(
                                      (c) =>
                                        !s.cycle ||
                                        String(c.semester) ===
                                          String(
                                            (
                                              {
                                                I: 1,
                                                II: 2,
                                                III: 3,
                                                IV: 4,
                                                V: 5,
                                                VI: 6,
                                                VII: 7,
                                                VIII: 8,
                                                IX: 9,
                                                X: 10,
                                              } as Record<string, number>
                                            )[s.cycle],
                                          ),
                                    )
                                    .map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.code} · {c.name}
                                      </option>
                                    ))}
                                </select>
                                <button
                                  onClick={() =>
                                    void submit(
                                      `/admin/sections/${s.id}/`,
                                      "PATCH",
                                      { course_id: link[s.id] },
                                      "Sección vinculada; revisa créditos y publícala",
                                    )
                                  }
                                >
                                  Vincular
                                </button>
                              </div>
                            </>
                          ) : (
                            <button
                              className="btn small"
                              onClick={() =>
                                void submit(
                                  `/admin/sections/${s.id}/`,
                                  "PATCH",
                                  { published: !s.published },
                                  "Publicación actualizada",
                                )
                              }
                            >
                              {s.published ? "Publicada ✓" : "Publicar"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="hint">
              Se muestran hasta 80 filas por búsqueda. Puedes filtrar por
              período, curso o docente.
            </p>
          </div>
        </>
      )}
      {page === "demanda" && (
        <div className="panel">
          <div className="row-between">
            <div>
              <span className="eyebrow">PLANIFICACIÓN DE SECCIONES</span>
              <h2>Reporte de demanda · {demand?.period || "—"}</h2>
            </div>
            <Badge kind="blue">{demand?.total_students || 0} alumnos</Badge>
          </div>
          <p>
            Secciones sugeridas = alumnos interesados ÷ capacidad supuesta (
            {demand?.capacity_assumption || 35}), redondeado hacia arriba. Cada
            alumno cuenta una sola vez por curso.
          </p>
          <div className="table-wrap inner">
            <table>
              <thead>
                <tr>
                  <th>Curso</th>
                  <th>Alumnos interesados</th>
                  <th>Secciones sugeridas</th>
                  <th>Preferencias de horario</th>
                </tr>
              </thead>
              <tbody>
                {demand?.courses.map((c) => (
                  <tr key={c.course_id}>
                    <td>
                      <strong>{c.course}</strong>
                      <small>Malla {c.code}</small>
                    </td>
                    <td>{c.students}</td>
                    <td>
                      <Badge kind="blue">{c.suggested_sections}</Badge>
                    </td>
                    <td>
                      {c.preferences
                        .map((p) => `${p.section}: ${p.students}`)
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!demand?.courses.length && (
              <div className="empty">
                Aún no se registraron preferencias de prematrícula.
              </div>
            )}
          </div>
        </div>
      )}
      {page === "alumnos" && (
        <>
          <div className="panel spaced">
            <span className="eyebrow">CALIFICACIONES</span>
            <h2>Registrar o rectificar nota</h2>
            <p>
              La nota final se registra por alumno, curso y período; cada cambio
              queda auditado.
            </p>
            <NewGrade data={data} submit={submit} />
          </div>
          <div className="panel spaced">
            <h2>Alumnos registrados</h2>
            <div className="table-wrap inner">
              <table>
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Nombre</th>
                    <th>Plan</th>
                    <th>Estado</th>
                    <th>Administrar cuenta</th>
                  </tr>
                </thead>
                <tbody>
                  {data.students.map((s) => (
                    <tr key={s.id}>
                      <td>{s.student_code}</td>
                      <td>{s.full_name}</td>
                      <td>{s.plan__name}</td>
                      <td>
                        <Badge kind={s.active ? "good" : "warn"}>
                          {s.active ? "Activo" : "Inactivo"}
                        </Badge>
                      </td>
                      <td>
                        <small>{s.email}</small>
                        {s.activation_pending && (
                          <Badge kind="warn">Pendiente de activación</Badge>
                        )}
                        <div className="account-actions">
                          <button
                            onClick={() => {
                              const name = window.prompt(
                                "Nombre completo",
                                s.full_name,
                              );
                              if (name)
                                void submit(
                                  `/admin/students/${s.id}/`,
                                  "PATCH",
                                  { full_name: name },
                                  "Nombre actualizado",
                                );
                            }}
                          >
                            Editar
                          </button>
                          <button
                            onClick={() =>
                              void submit(
                                `/admin/students/${s.id}/`,
                                "PATCH",
                                { active: !s.active },
                                s.active
                                  ? "Cuenta suspendida"
                                  : "Cuenta reactivada",
                              )
                            }
                          >
                            {s.active ? "Suspender" : "Reactivar"}
                          </button>
                          <button
                            onClick={() => {
                              const password = window.prompt(
                                "Contraseña temporal (mínimo 12 caracteres)",
                              );
                              if (password)
                                void submit(
                                  `/admin/students/${s.id}/`,
                                  "PATCH",
                                  { temporary_password: password },
                                  "Contraseña temporal creada",
                                );
                            }}
                          >
                            Restablecer clave
                          </button>
                          <button
                            disabled={s.activation_pending}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `¿Habilitar la activación para ${s.full_name}? Su contraseña actual dejará de funcionar.`,
                                )
                              )
                                void submit(
                                  `/admin/students/${s.id}/`,
                                  "PATCH",
                                  { enable_activation: true },
                                  "Activación habilitada; el alumno ya puede crear su cuenta",
                                );
                            }}
                          >
                            {s.activation_pending
                              ? "Activación pendiente"
                              : "Habilitar activación"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {page === "auditoria" && (
        <div className="panel">
          <p>Últimos 100 cambios efectuados desde el portal.</p>
          <div className="table-wrap inner">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Acción</th>
                  <th>Registro</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((a, i) => (
                  <tr key={i}>
                    <td>{new Date(a.created_at).toLocaleString("es-PE")}</td>
                    <td>{a.actor}</td>
                    <td>{a.action}</td>
                    <td>{a.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

function NewSection({
  data,
  submit,
}: {
  data: AdminData;
  submit: (p: string, m: string, b: unknown, s: string) => Promise<void>;
}) {
  const [period, setPeriod] = useState(
    data.periods.find((p) => p.is_current)?.id || 0,
  );
  const [course, setCourse] = useState(data.courses[0]?.id || 0);
  const [section, setSection] = useState("");
  const [teacher, setTeacher] = useState(0);
  const [classroom, setClassroom] = useState("");
  const [official, setOfficial] = useState("");
  const [capacity, setCapacity] = useState(35);
  const [meetings, setMeetings] = useState([
    { day: 0, start: "08:00", end: "09:40" },
  ]);

  function update(i: number, key: "day" | "start" | "end", value: string) {
    setMeetings((old) =>
      old.map((m, j) =>
        j === i ? { ...m, [key]: key === "day" ? Number(value) : value } : m,
      ),
    );
  }

  return (
    <form
      className="grid-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(
          "/admin/sections/",
          "POST",
          {
            period_id: period,
            course_id: course,
            section,
            teacher_id: teacher || null,
            classroom,
            official_code: official,
            capacity,
            meetings,
          },
          "Sección creada y publicada correctamente.",
        );
        setSection("");
      }}
    >
      <label>
        Período
        <select
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          {data.periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code}
            </option>
          ))}
        </select>
      </label>
      <label>
        Curso
        <select
          value={course}
          onChange={(e) => setCourse(Number(e.target.value))}
        >
          {data.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Sección
        <input
          required
          placeholder="Ej.: MD"
          value={section}
          onChange={(e) => setSection(e.target.value)}
        />
      </label>
      <label>
        Docente
        <select
          value={teacher}
          onChange={(e) => setTeacher(Number(e.target.value))}
        >
          <option value={0}>Por asignar</option>
          {data.teachers.map((t) => (
            <option value={t.id} key={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Salón
        <input
          placeholder="Ej.: B-504"
          value={classroom}
          onChange={(e) => setClassroom(e.target.value)}
        />
      </label>
      <label>
        Código oficial
        <input
          placeholder="Ej.: 100382"
          value={official}
          onChange={(e) => setOfficial(e.target.value)}
        />
      </label>
      <label>
        Vacantes
        <input
          type="number"
          min="1"
          value={capacity}
          onChange={(e) => setCapacity(Number(e.target.value))}
        />
      </label>
      <div className="meeting-editor">
        <strong>Sesiones semanales</strong>
        {meetings.map((m, i) => (
          <div className="meeting-row" key={i}>
            <select
              value={m.day}
              onChange={(e) => update(i, "day", e.target.value)}
            >
              {days.map((d, n) => (
                <option key={d} value={n}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="time"
              value={m.start}
              onChange={(e) => update(i, "start", e.target.value)}
            />
            <input
              type="time"
              value={m.end}
              onChange={(e) => update(i, "end", e.target.value)}
            />
            {meetings.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setMeetings((old) => old.filter((_, j) => j !== i))
                }
              >
                ×
              </button>
            )}
          </div>
        ))}
        <button
          className="add-meeting"
          type="button"
          onClick={() =>
            setMeetings((old) => [
              ...old,
              { day: 1, start: "08:00", end: "09:40" },
            ])
          }
        >
          + Agregar sesión
        </button>
      </div>
      <button className="btn primary">Crear sección</button>
    </form>
  );
}

function NewGrade({
  data,
  submit,
}: {
  data: AdminData;
  submit: (p: string, m: string, b: unknown, s: string) => Promise<void>;
}) {
  const [student, setStudent] = useState(data.students[0]?.id || 0);
  const [course, setCourse] = useState(data.courses[0]?.id || 0);
  const [period, setPeriod] = useState(data.periods[0]?.id || 0);
  const [score, setScore] = useState("");

  return (
    <form
      className="stack-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(
          "/admin/grades/",
          "POST",
          { student_id: student, course_id: course, period_id: period, score },
          "Nota registrada",
        );
        setScore("");
      }}
    >
      <label>
        Alumno
        <select
          value={student}
          onChange={(e) => setStudent(Number(e.target.value))}
        >
          {data.students.map((s) => (
            <option value={s.id} key={s.id}>
              {s.student_code} · {s.full_name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Curso
        <select
          value={course}
          onChange={(e) => setCourse(Number(e.target.value))}
        >
          {data.courses.map((c) => (
            <option value={c.id} key={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Período
        <select
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          {data.periods
            .filter((p) => ["HISTORICO", "2026-1", "2026-2", "2027-1", "2027-2"].includes(p.code))
            .map((p) => (
              <option value={p.id} key={p.id}>
                {p.code}
              </option>
            ))}
        </select>
      </label>
      <label>
        Nota final (0–20)
        <input
          type="number"
          min="0"
          max="20"
          step="0.01"
          required
          value={score}
          onChange={(e) => setScore(e.target.value)}
        />
      </label>
      <button className="btn primary">Guardar nota</button>
    </form>
  );
}
