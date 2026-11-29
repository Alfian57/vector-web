"use client";

import Link from "next/link";
import { ArrowLeft, KeyRound, Lock, Phone, User } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { radarPath } from "@/lib/routes";
import { passwordMinimum, whatsappOtpLength } from "@/lib/whatsapp";
import { FieldLabel } from "../_components/field-label";
import { PasswordInput } from "../_components/password-input";
import { AuthShowcase } from "./auth-showcase";
import { useAuthFlow, type AuthMode } from "./use-auth-flow";
import styles from "./auth-page.module.css";

const titles: Record<AuthMode, string> = {
  login: "Selamat datang kembali.",
  signup: "Daftar akun petani.",
  forgot: "Atur ulang kata sandi.",
  link: "Hubungkan WhatsApp.",
};

const subtitles: Record<AuthMode, string> = {
  login: "Masuk untuk melanjutkan pemantauan di VECTOR.",
  signup: "Daftar dengan nomor WhatsApp untuk melapor di VECTOR.",
  forgot: "Pulihkan akses akun melalui kode verifikasi WhatsApp.",
  link: "Hubungkan nomor WhatsApp untuk masuk dan memulihkan kata sandi.",
};

const actions: Record<AuthMode, string> = {
  login: "Masuk",
  signup: "Buat akun",
  forgot: "Simpan kata sandi baru",
  link: "Hubungkan WhatsApp",
};

export function AuthForm() {
  const params = useSearchParams();
  const {
    destination,
    mode,
    phone,
    setPhone,
    identifier,
    setIdentifier,
    codeSent,
    message,
    error,
    busy,
    verifying,
    change,
    submit,
    resend,
  } = useAuthFlow({
    nextPath: params.get("next"),
    initialMode: params.get("mode") === "link" ? "link" : "login",
    initialError:
      params.get("notice") === "account-unavailable"
        ? "Layanan akun sedang tidak tersedia. Coba masuk lagi saat layanan pulih."
        : "",
  });

  const passwordLabel = mode === "forgot" ? "Kata sandi baru" : mode === "link" ? "Kata sandi saat ini" : "Kata sandi";
  const isNewPassword = mode === "forgot" || mode === "signup";
  const activeSubtitle = verifying
    ? `Masukkan kode verifikasi yang dikirim ke ${phone}.`
    : subtitles[mode];

  return (
    <main className={styles.shell}>
      <AuthShowcase />

      <section className={styles.formPane} aria-labelledby="auth-heading">
        <div className={styles.formContainer}>
          {mode === "link" && (
            <Link href={destination ?? radarPath} className={styles.backLink}>
              <ArrowLeft size={15} aria-hidden="true" />
              Kembali ke dasbor
            </Link>
          )}

          <header className={styles.headerGroup}>
            <p className={styles.eyebrow}>Ruang kerja VECTOR</p>
            <h1 className={styles.title} id="auth-heading">
              {titles[mode]}
            </h1>
            <p className={styles.subtitle}>{activeSubtitle}</p>
          </header>

          <form className={styles.form} onSubmit={submit} key={`${mode}-${codeSent}`}>
            {mode === "login" && (
              <label className={styles.fieldGroup}>
                <FieldLabel required>Nomor WhatsApp atau email</FieldLabel>
                <span className={styles.inputWrap}>
                  <User size={18} className={styles.inputIcon} aria-hidden="true" />
                  <input
                    name="identifier"
                    className={styles.inputControl}
                    placeholder="Contoh: 081234567890"
                    required
                    autoComplete="username"
                    maxLength={254}
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                  />
                </span>
              </label>
            )}

            {mode !== "login" && !verifying && (
              <label className={styles.fieldGroup}>
                <FieldLabel required>Nomor WhatsApp</FieldLabel>
                <span className={styles.inputWrap}>
                  <Phone size={18} className={styles.inputIcon} aria-hidden="true" />
                  <input
                    name="phone"
                    type="tel"
                    className={styles.inputControl}
                    placeholder="Contoh: 081234567890"
                    required
                    autoComplete="tel"
                    maxLength={30}
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </span>
              </label>
            )}

            {verifying && (
              <label className={styles.fieldGroup}>
                <FieldLabel required>Kode WhatsApp</FieldLabel>
                <span className={styles.inputWrap}>
                  <KeyRound size={18} className={styles.inputIcon} aria-hidden="true" />
                  <input
                    name="code"
                    className={styles.inputControl}
                    placeholder="Contoh: 123456"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern={`[0-9]{${whatsappOtpLength}}`}
                    maxLength={whatsappOtpLength}
                  />
                </span>
              </label>
            )}

            {mode === "signup" && verifying && (
              <label className={styles.fieldGroup}>
                <FieldLabel required>Nama</FieldLabel>
                <span className={styles.inputWrap}>
                  <User size={18} className={styles.inputIcon} aria-hidden="true" />
                  <input
                    name="name"
                    className={styles.inputControl}
                    placeholder="Contoh: Dewi Lestari"
                    required
                    maxLength={100}
                    autoComplete="name"
                  />
                </span>
              </label>
            )}

            {(mode === "login" || verifying) && (
              <div className={styles.fieldGroup}>
                <label htmlFor="auth-password">
                  <FieldLabel required>{passwordLabel}</FieldLabel>
                </label>
                <div className={styles.inputWrap}>
                  <Lock size={18} className={styles.inputIcon} aria-hidden="true" />
                  <PasswordInput
                    id="auth-password"
                    name="password"
                    className={`${styles.inputControl} ${styles.passwordControl}`}
                    placeholder={isNewPassword ? `Minimal ${passwordMinimum} karakter` : "Masukkan kata sandi"}
                    required
                    minLength={isNewPassword ? passwordMinimum : 1}
                    maxLength={128}
                    autoComplete={isNewPassword ? "new-password" : "current-password"}
                  />
                </div>
              </div>
            )}

            {mode === "login" && (
              <div className={styles.formAuxRow}>
                <button type="button" className={styles.auxLink} disabled={busy} onClick={() => change("forgot")}>
                  Lupa kata sandi?
                </button>
              </div>
            )}

            {verifying && (
              <div className={styles.formAuxRow}>
                <button type="button" className={styles.auxLink} disabled={busy} onClick={() => void resend()}>
                  Kirim ulang kode
                </button>
                <button type="button" className={styles.auxLink} disabled={busy} onClick={() => change(mode)}>
                  Ubah nomor
                </button>
              </div>
            )}

            {error && (
              <p className={styles.errorMessage} role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className={styles.statusMessage} role="status">
                {message}
              </p>
            )}

            <button className={styles.submitButton} disabled={busy}>
              {busy ? "Memproses…" : mode === "login" || verifying ? actions[mode] : "Kirim kode WhatsApp"}
            </button>
          </form>

          {mode !== "link" && (
            <div className={styles.footerLinks}>
              {mode === "login" ? (
                <span className={styles.footerPrompt}>
                  Belum punya akun?
                  <button type="button" className={styles.inlineLink} disabled={busy} onClick={() => change("signup")}>
                    Daftar akun petani
                  </button>
                </span>
              ) : (
                <span className={styles.footerPrompt}>
                  Sudah punya akun?
                  <button type="button" className={styles.inlineLink} disabled={busy} onClick={() => change("login")}>
                    Masuk
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
