"use client";

import { useRef, useState, type FormEvent } from "react";
import { api, errorMessage, jsonRequest } from "@/lib/client";
import { tw } from "@/lib/tw";
import { showToast } from "../_components/toast";

export function ClarificationRequestForm({
  reportId,
  evidenceRevision,
  onSaved,
}: {
  reportId: string;
  evidenceRevision: number;
  onSaved: () => void;
}) {
  const attempt = useRef<{ id: string; message: string }>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const message = String(new FormData(event.currentTarget).get("message") ?? "").trim();
    if (!message) {
      setIssue("Jelaskan foto atau keterangan yang diperlukan.");
      return;
    }
    const id = attempt.current?.message === message ? attempt.current.id : crypto.randomUUID();
    attempt.current = { id, message };
    setBusy(true);
    setIssue("");
    try {
      await api(`reports/${reportId}/clarifications`, jsonRequest("POST", { id, message, evidenceRevision }));
      showToast("Permintaan kelengkapan dikirim ke petani.");
      onSaved();
    } catch (error) {
      setIssue(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <details className={tw("panel-note")}>
      <summary>Minta kelengkapan</summary>
      <form className={tw("field-form embedded")} onSubmit={submit}>
        <label>
          Foto atau keterangan yang diminta
          <textarea name="message" rows={2} maxLength={600} required disabled={busy} />
        </label>
        {issue && (
          <p role="alert" className={tw("error-text")}>
            {issue}
          </p>
        )}
        <button className={tw("secondary")} disabled={busy}>
          {busy ? "Mengirim…" : "Kirim permintaan"}
        </button>
      </form>
    </details>
  );
}
