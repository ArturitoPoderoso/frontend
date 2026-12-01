import { useState } from "react";
import { Camera } from "lucide-react";

import { api, changePhoto, type Identity } from "../api";
import { explain } from "../utils";

export function PasswordChange({
  onChanged,
  onLogout,
}: {
  onChanged: (me: Identity) => void;
  onLogout: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="login-screen account-security-screen">
      <div className="login-form-zone">
        <div className="login-card">
          <span className="eyebrow">SEGURIDAD DE LA CUENTA</span>
          <h2>Crea una contraseña personal</h2>
          <p>
            La contraseña inicial es temporal. Debes reemplazarla antes de
            continuar.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newPassword !== confirm) {
                setError("Las contraseñas nuevas no coinciden.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                onChanged(
                  await api<Identity>("/auth/change-password/", "POST", {
                    current_password: currentPassword,
                    new_password: newPassword,
                  }),
                );
              } catch (requestError) {
                setError(explain(requestError));
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Contraseña inicial
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </label>
            <label>
              Nueva contraseña
              <input
                type="password"
                required
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <label>
              Confirmar contraseña
              <input
                type="password"
                required
                minLength={12}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            {error && <div className="alert error">{error}</div>}
            <button className="btn primary wide" disabled={busy}>
              {busy ? "Guardando..." : "Cambiar contraseña"}
            </button>
          </form>
          <button className="text-button" onClick={onLogout}>
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}

export function ProfilePage({
  me,
  inform,
  reloadMe,
}: {
  me: Identity;
  inform: (s: string) => void;
  reloadMe: () => Promise<unknown>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setError("");
    setBusy(true);
    try {
      await changePhoto(file);
      await reloadMe();
      inform("Foto de perfil actualizada.");
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setError("");
    setBusy(true);
    try {
      await changePhoto();
      await reloadMe();
      inform("Foto de perfil eliminada.");
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <span className="eyebrow">CUENTA PERSONAL</span>
        <h1>Mi perfil</h1>
        <p>
          Personaliza la foto que aparece junto a tu nombre. Solo tú puedes
          consultar y cambiar tu imagen.
        </p>
      </div>
      <div className="panel profile-card">
        <span className="avatar profile-avatar">
          {me.has_photo ? (
            <img
              src={`/api/profile/photo/?v=${encodeURIComponent(me.photo_version || "")}`}
              alt="Mi foto"
            />
          ) : (
            me.name.slice(0, 1)
          )}
        </span>
        <div>
          <h2>{me.name}</h2>
          <p>
            {me.role === "teacher"
              ? "Docente"
              : me.role === "admin"
                ? "Personal administrativo"
                : "Alumno"}{" "}
            · Usuario {me.username}
          </p>
          {me.student_code && <p>Código: {me.student_code}</p>}
          <label className="btn primary photo-input">
            <Camera size={16} />
            {busy ? "Guardando..." : "Subir foto"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = "";
              }}
            />
          </label>
          {me.has_photo && (
            <button
              className="btn outline"
              disabled={busy}
              onClick={() => void remove()}
            >
              Eliminar foto
            </button>
          )}
          <p className="hint">
            JPEG, PNG o WebP · máximo 2 MB · el servidor adapta la imagen a 512
            px.
          </p>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
    </>
  );
}
