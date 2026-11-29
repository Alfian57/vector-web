import { useId } from "react";

export function ReportEmptyState() {
  const id = useId();
  return (
    <div className="report-empty-state">
      <svg viewBox="0 0 300 148" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-arch`} x1="150" y1="24" x2="150" y2="146" gradientUnits="userSpaceOnUse">
            <stop stopColor="#e7efcf" />
            <stop offset="1" stopColor="#f9fbf2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-folder`} x1="112" y1="87" x2="175" y2="137" gradientUnits="userSpaceOnUse">
            <stop stopColor="#a6c96b" />
            <stop offset="1" stopColor="#648d38" />
          </linearGradient>
          <linearGradient id={`${id}-paper`} x1="155" y1="16" x2="155" y2="117" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fffef8" />
            <stop offset="1" stopColor="#edecdf" />
          </linearGradient>
        </defs>
        <path d="M9 146C30 74 84 36 150 36s120 38 141 110" fill={`url(#${id}-arch)`} />
        <ellipse cx="156" cy="134" rx="79" ry="6" fill="#476129" opacity=".1" />
        <path d="M105 119 98 78q-2-9 8-9h28l9 11h71q9 0 7 11l-9 33z" fill="#668b3d" />
        <rect x="127" y="17" width="64" height="102" rx="7" transform="rotate(6 127 17)" fill="#dddecf" />
        <rect
          x="111"
          y="28"
          width="78"
          height="99"
          rx="7"
          transform="rotate(-5 111 28)"
          fill={`url(#${id}-paper)`}
          stroke="#e7e7d9"
        />
        <rect
          x="130"
          y="34"
          width="71"
          height="92"
          rx="7"
          transform="rotate(8 130 34)"
          fill={`url(#${id}-paper)`}
          stroke="#e4e5d8"
        />
        <path
          d="m141 52 41 6m-43 10 37 5m-40 11 35 4m-37 12 27 4"
          stroke="#bdc7ad"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="m105 102 30-1 8 8 64-4q9 0 7 9l-4 13q-1 7-10 7h-88q-8 0-9-8l-4-14q-2-9 6-10Z"
          fill={`url(#${id}-folder)`}
        />
        <path d="M111 132c-25-3-40-15-41-33 19 0 34 10 41 33Z" fill="#adc76d" />
        <path d="M106 130c-16-16-20-32-13-46 16 12 20 27 13 46Z" fill="#82aa50" />
        <path d="m76 104 29 26m-9-39 10 39" stroke="#638c3c" strokeWidth="1.5" strokeLinecap="round" />
        <path d="m214 18-2 7m15-1-6 5m14 7-8 1" stroke="#85a653" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <h3>Belum ada laporan.</h3>
      <p>Laporan yang sudah terkirim ke server akan muncul di sini.</p>
    </div>
  );
}
