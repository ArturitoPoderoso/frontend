import { useEffect, useState } from "react";
import { BookOpen, CalendarDays, Download, Users } from "lucide-react";

import { api, downloadTeacherReport, type TeacherData } from "../api";
import { Badge, Stat } from "./Shared";
import { explain, type Page } from "../utils";

export default function TeacherPage({
  page,
  period,
}: {
  page: Page;
  period: string;
}) {
  const [data, setData] = useState<TeacherData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!period) return;
    setData(null);
    api<TeacherData>(`/teacher/sections/?period=${encodeURIComponent(period)}`)
      .then(setData)
      .catch((e) => setError(explain(e)));
  }, [period]);

  async function download(sectionId?: number) {
    setBusy(true);
    setError("");
    try {
      await downloadTeacherReport(period, sectionId);
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <span className="eyebrow">
          DOCENCIA · PERÍODO {period || "SIN PERÍODO"}
        </span>
        <h1>
          {page === "inicio" ? "Mi actividad docente" : "Mis cursos y alumnos"}
        </h1>
        <p>
          Consulta las secciones asignadas, las sesiones y únicamente los
          alumnos que confirmaron su matrícula.
        </p>
      </div>
      {data && (
        <>
          <div className="stat-grid">
            <Stat
              label="SECCIONES"
              value={String(data.sections.length)}
              note="Asignadas en este período"
              icon={<BookOpen />}
            />
            <Stat
              label="ALUMNOS"
              value={String(
                data.sections.reduce((n, s) => n + s.students.length, 0),
              )}
              note="Matrículas en mis secciones"
              icon={<Users />}
            />
            <Stat
              label="PERÍODO"
              value={data.period}
              note="Carga horaria"
              icon={<CalendarDays />}
            />
          </div>
          <div className="teacher-actions">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => void download()}
            >
              <Download size={16} /> Exportar horario y alumnos en PDF
            </button>
          </div>
          {data.sections.map((s) => (
            <section className="panel teacher-section" key={s.id}>
              <div className="row-between">
                <div>
                  <span className="eyebrow">
                    {s.official_code || "CÓDIGO PENDIENTE"} · SECCIÓN{" "}
                    {s.section}
                  </span>
                  <h2>{s.course_name}</h2>
                  <p>
                    Salón {s.classroom} · {s.students.length} alumnos
                    matriculados
                  </p>
                </div>
                <button
                  className="btn outline"
                  disabled={busy}
                  onClick={() => void download(s.id)}
                >
                  <Download size={15} /> PDF
                </button>
              </div>
              <div className="teacher-meetings">
                {s.meetings.map((m, i) => (
                  <Badge key={i} kind="blue">
                    {m.day_name} {m.start}–{m.end}
                  </Badge>
                ))}
              </div>
              <div className="table-wrap inner">
                <table>
                  <thead>
                    <tr>
                      <th>Código del alumno</th>
                      <th>Nombre</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.students.map((student) => (
                      <tr key={student.code}>
                        <td>{student.code}</td>
                        <td>
                          <strong>{student.name}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!s.students.length && (
                  <div className="empty">
                    Todavía no hay matrículas confirmadas en esta sección.
                  </div>
                )}
              </div>
            </section>
          ))}
          {!data.sections.length && (
            <div className="panel empty">
              No hay cursos asignados para el período actual.
            </div>
          )}
        </>
      )}
      {!data && !error && (
        <div className="center">Cargando clases y alumnos...</div>
      )}
      {error && <div className="alert error">{error}</div>}
    </>
  );
}
