import { useEffect, useMemo, useState } from "react";
import type { Section } from "../api";
import { days } from "../utils";

export function Badge({
  children,
  kind = "neutral",
}: {
  children: React.ReactNode;
  kind?: "neutral" | "good" | "warn" | "blue";
}) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

export function Stat({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="stat">
      <span className="stat-icon">{icon}</span>
      <div className="eyebrow">{label}</div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

export function Timetable({ sections }: { sections: Section[] }) {
  const periods = useMemo(() => {
    const list = Array.from(
      new Set(sections.map((s) => s.period_code || s.period || "2027-1")),
    ).sort();
    return list.length ? list : ["2027-1"];
  }, [sections]);

  const [activeTab, setActiveTab] = useState<string>(periods[0] || "2027-1");

  useEffect(() => {
    if (periods.length && !periods.includes(activeTab)) {
      setActiveTab(periods[0]);
    }
  }, [periods, activeTab]);

  const activeSections = useMemo(
    () =>
      sections.filter(
        (s) => (s.period_code || s.period || "2027-1") === activeTab,
      ),
    [sections, activeTab],
  );

  return (
    <div className="panel spaced">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <span className="eyebrow">MATRÍCULA CONFIRMADA</span>
          <h2 style={{ margin: 0 }}>Mi horario semanal</h2>
        </div>
        {periods.length > 1 && (
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              background: "#f5f5f5",
              padding: "4px",
              borderRadius: "8px",
            }}
          >
            {periods.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setActiveTab(p)}
                style={{
                  padding: "6px 16px",
                  borderRadius: "6px",
                  border: "none",
                  fontWeight: activeTab === p ? "600" : "normal",
                  background:
                    activeTab === p ? "var(--primary, #c62828)" : "transparent",
                  color: activeTab === p ? "#fff" : "#555",
                  cursor: "pointer",
                  fontSize: "0.88rem",
                  transition: "all 0.2s ease",
                }}
              >
                Semestre {p}{" "}
                {p.endsWith("-1")
                  ? "(1er Semestre)"
                  : p.endsWith("-2")
                    ? "(2do Semestre)"
                    : ""}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="week-grid" style={{ marginTop: "1rem" }}>
        {days.map((day, i) => (
          <div className="week-day" key={day}>
            <strong>{day}</strong>
            {activeSections.flatMap((s) =>
              s.meetings
                .filter((m) => m.day === i)
                .map((m) => (
                  <div className="week-event" key={`${s.id}-${m.start}`}>
                    <b>
                      {m.start}–{m.end}
                    </b>
                    <span>{s.course_name}</span>
                    <small>
                      {s.section} · {s.classroom}
                    </small>
                  </div>
                )),
            )}
            {activeSections.every((s) =>
              s.meetings.every((m) => m.day !== i),
            ) && <small className="free-day">Sin clases</small>}
          </div>
        ))}
      </div>
    </div>
  );
}
