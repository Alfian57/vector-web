import { Suspense } from "react";
import { AuthForm } from "./auth-form";
import styles from "./auth-page.module.css";

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <main className={styles.shell}>
          <div className={styles.showcase} aria-hidden="true" />
          <div className={styles.formPane}>
            <div className={styles.formContainer}>
              <p role="status">Memuat akun…</p>
            </div>
          </div>
        </main>
      }
    >
      <AuthForm />
    </Suspense>
  );
}
