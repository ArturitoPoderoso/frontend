import { lazy, Suspense, useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings2,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";

import { api, csrf, type Identity } from "./api";
import { Login, RoleSelector } from "./components/Auth";
import { PasswordChange, ProfilePage } from "./components/AccountPages";
import { Badge } from "./components/Shared";
import type { Page } from "./utils";

const StudentPage = lazy(() => import("./components/StudentPage"));
const TeacherPage = lazy(() => import("./components/TeacherPage"));
const AdminPage = lazy(() => import("./components/AdminPage"));

export default function App() {
  const [me, setMe] = useState<Identity | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<Page>("inicio");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.all([
      csrf().catch(() => ""),
      api<Identity>("/me/").catch(() => null),
    ])
      .then(([, identityData]) => {
        if (identityData) setMe(identityData);
      })
      .finally(() => setLoading(false));
  }, []);

  const isAuthenticated = Boolean(me);
  useEffect(() => {
    if (!isAuthenticated) return;
    const meInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        api<Identity>("/me/").then(setMe).catch(() => {});
      }
    }, 20000);
    return () => clearInterval(meInterval);
  }, [isAuthenticated]);

  async function out() {
    await api("/auth/logout/", "POST");
    setMe(null);
    setPage("inicio");
  }

  if (loading)
    return (
      <div className="center">
        <div className="spinner" /> Cargando portal...
      </div>
    );
  if (!me)
    return (
      <Login
        onLogin={(v) => {
          setMe(v);
          setPage("inicio");
        }}
      />
    );
  if (me.must_change_password)
    return <PasswordChange onChanged={setMe} onLogout={() => void out()} />;
  if (!me.role)
    return (
      <RoleSelector
        me={me}
        onSelect={(v) => {
          setMe(v);
          setPage("inicio");
        }}
        onLogout={() => void out()}
      />
    );

  const admin = me.role === "admin";
  const teacher = me.role === "teacher";
  const nav: { id: Page; label: string; icon: React.ReactNode }[] = admin
    ? [
        { id: "inicio", label: "Resumen", icon: <LayoutDashboard size={18} /> },
        { id: "admin", label: "Configuración", icon: <Settings2 size={18} /> },
        {
          id: "oferta",
          label: "Oferta académica",
          icon: <CalendarDays size={18} />,
        },
        {
          id: "demanda",
          label: "Demanda y prematrícula",
          icon: <BarChart3 size={18} />,
        },
        { id: "alumnos", label: "Alumnos y notas", icon: <Users size={18} /> },
        {
          id: "auditoria",
          label: "Auditoría",
          icon: <ShieldCheck size={18} />,
        },
        { id: "perfil", label: "Mi perfil", icon: <UserRound size={18} /> },
      ]
    : teacher
      ? [
          {
            id: "inicio",
            label: "Resumen",
            icon: <LayoutDashboard size={18} />,
          },
          {
            id: "docencia",
            label: "Mis cursos y alumnos",
            icon: <Users size={18} />,
          },
          { id: "perfil", label: "Mi perfil", icon: <UserRound size={18} /> },
        ]
      : [
          {
            id: "inicio",
            label: "Inicio",
            icon: <LayoutDashboard size={18} />,
          },
          ...(me.has_enrollment
            ? []
            : [
                {
                  id: "matricula" as Page,
                  label: "Matrícula",
                  icon: <ClipboardList size={18} />,
                },
              ]),
          {
            id: "historial",
            label: "Notas e historial",
            icon: <BookOpen size={18} />,
          },
          {
            id: "malla",
            label: "Mi malla curricular",
            icon: <GraduationCap size={18} />,
          },
          { id: "perfil", label: "Mi perfil", icon: <UserRound size={18} /> },
        ];

  const reloadMe = () => api<Identity>("/me/").then(setMe);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="faculty-logo" src="/fiis-logo.png" alt="Logo FIIS" />
          <span>
            FIIS<span className="brand-dot">.</span>
          </span>
        </div>
        <div className="portal-label">PORTAL ACADÉMICO</div>
        <div className="nav-title">MENÚ PRINCIPAL</div>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                setPage(n.id);
                setNotice("");
              }}
              className={page === n.id ? "selected" : ""}
            >
              {n.icon}
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-end">
          <div className="school-mini">
            <GraduationCap size={19} /> Ingeniería de Sistemas
          </div>
          {me.roles.length > 1 && (
            <button
              className="logout"
              onClick={() => {
                setMe({ ...me, role: null });
                setPage("inicio");
              }}
            >
              <Users size={17} /> Cambiar perfil
            </button>
          )}
          <button className="logout" onClick={() => void out()}>
            <LogOut size={17} /> Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="workspace">
        <header className="topbar">
          <div className="crumb">
            FIIS <span>/</span> {nav.find((x) => x.id === page)?.label}
          </div>
          <div className="top-right">
            <Badge kind="blue">{me.period?.code || "Sin período"}</Badge>
            <span className="avatar">
              {me.has_photo ? (
                <img
                  src={`/api/profile/photo/?v=${encodeURIComponent(me.photo_version || "")}`}
                  alt="Foto de perfil"
                />
              ) : (
                me.name.slice(0, 1)
              )}
            </span>
            <div className="account">
              <strong>{me.name}</strong>
              <small>
                {admin
                  ? "Administrador"
                  : teacher
                    ? "Docente"
                    : `Alumno (Ciclo ${me.official_cycle || "1"})`}{" "}
                · {me.email}
              </small>
            </div>
          </div>
        </header>
        <div className="mobile-nav">
          {nav.map((n) => (
            <button
              className={page === n.id ? "selected" : ""}
              key={n.id}
              onClick={() => setPage(n.id)}
            >
              {n.label}
            </button>
          ))}
          {me.roles.length > 1 && (
            <button onClick={() => setMe({ ...me, role: null })}>
              Cambiar perfil
            </button>
          )}
          <button onClick={() => void out()}>Salir</button>
        </div>
        <div className="content">
          {notice && (
            <div className="alert good" role="status">
              <Check size={18} />
              {notice}
              <button onClick={() => setNotice("")}>×</button>
            </div>
          )}
          <Suspense
            fallback={
              <div className="center">
                <div className="spinner" /> Cargando módulo...
              </div>
            }
          >
            {page === "perfil" ? (
              <ProfilePage me={me} inform={setNotice} reloadMe={reloadMe} />
            ) : teacher ? (
              <TeacherPage page={page} period={me.period?.code || ""} />
            ) : admin ? (
              <AdminPage page={page} inform={setNotice} reloadMe={reloadMe} />
            ) : (
              <StudentPage
                page={page}
                me={me}
                inform={setNotice}
                reloadMe={reloadMe}
              />
            )}
          </Suspense>
        </div>
      </main>
    </div>
  );
}
