import { Info, ScanLine } from "lucide-react";
import { useId } from "react";
import { cropLabels, findings, type AiPrediction } from "@/lib/domain";
import { tw } from "@/lib/tw";
import styles from "./report-analysis.module.css";

function Confidence({ label, confidence }: { label: string; confidence: number }) {
  const percent = Math.round(confidence * 100);

  return (
    <div className={styles.confidence}>
      <dt>{label}</dt>
      <dd>
        {percent}%
        <span className={styles.track} aria-hidden="true">
          <span style={{ inlineSize: `${percent}%` }} />
        </span>
      </dd>
    </div>
  );
}

export function ReportAnalysis({
  prediction,
  pending,
  issue,
  onApply,
  disabled,
}: {
  prediction?: AiPrediction;
  pending: boolean;
  issue: string;
  onApply?: () => void;
  disabled: boolean;
}) {
  const labelId = useId();

  if (pending || issue) {
    return (
      <p className={styles.status} role="status">
        {pending ? <ScanLine size={17} aria-hidden="true" /> : <Info size={17} aria-hidden="true" />}
        {pending ? "Menganalisis foto dengan AI…" : issue}
      </p>
    );
  }
  if (!prediction) return null;

  const { crop, condition, topConditions } = prediction;
  const alternatives =
    condition.confidence < 0.75 ? topConditions.filter((candidate) => candidate.label !== condition.label) : [];

  return (
    <section className={styles.result} aria-labelledby={labelId}>
      <div className={styles.summary} role="status">
        <span className={styles.icon}>
          <ScanLine size={21} aria-hidden="true" />
        </span>
        <p id={labelId} className={styles.label}>
          Saran AI
        </p>
        <span className={styles.crop}>{cropLabels[crop.label]}</span>
        <h3 className={styles.finding}>{findings[condition.label]}</h3>
      </div>

      <dl className={styles.scores}>
        <Confidence label="Keyakinan komoditas" confidence={crop.confidence} />
        <Confidence label="Keyakinan temuan" confidence={condition.confidence} />
      </dl>

      {alternatives.length > 0 && (
        <div className={styles.alternatives}>
          <p className={styles.label}>Kemungkinan lain</p>
          <ul role="list">
            {alternatives.map((candidate) => (
              <li key={candidate.label}>
                <span>{findings[candidate.label]}</span>
                <span>{Math.round(candidate.confidence * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.footer}>
        <p>
          <Info size={15} aria-hidden="true" />
          <span>PPL menetapkan temuan akhir setelah memeriksa laporan.</span>
        </p>
        {onApply && (
          <button type="button" className={tw("secondary")} disabled={disabled} onClick={onApply}>
            Gunakan saran AI
          </button>
        )}
      </div>
    </section>
  );
}
