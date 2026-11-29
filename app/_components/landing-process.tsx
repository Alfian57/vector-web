import { Camera, ClipboardCheck, ClipboardList, Map, MapPin, ShieldCheck, Sprout } from "lucide-react";
import styles from "../landing-motion.module.css";

const steps = [
  {
    icon: Map,
    title: "Unduh peta",
    description: "Buka radar selagi terhubung dan pilih Siapkan offline sebelum berangkat ke sawah.",
  },
  {
    icon: Camera,
    title: "Foto dan tandai lokasi",
    description: "Simpan foto dan gejala yang terlihat. Laporan terkirim saat perangkat kembali terhubung.",
  },
  {
    icon: ClipboardCheck,
    title: "Cek hasil verifikasi",
    description: "Lacak peninjauan oleh petugas penyuluh lapangan (PPL) dan lihat temuan terkonfirmasi di radar.",
  },
];

const roles = [
  {
    icon: Sprout,
    title: "Petani dan pengamat",
    description: "Laporkan gejala dan ikuti peringatan untuk petak yang Anda pantau.",
  },
  {
    icon: ShieldCheck,
    title: "Penyuluh lapangan",
    description: "Verifikasi temuan, catat tindak lanjut, dan beri kabar kepada petani.",
  },
  {
    icon: ClipboardList,
    title: "Pengelola VECTOR",
    description: "Kelola akses petugas dan terbitkan panduan lapangan.",
  },
];

export function LandingProcess() {
  return (
    <section id="cara-kerja" tabIndex={-1} className={styles.workflow} aria-labelledby="process-heading">
      <svg
        className={styles.workflowWaves}
        viewBox="0 0 1440 420"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="workflow-hill-back" x1="720" y1="20" x2="720" y2="380" gradientUnits="userSpaceOnUse">
            <stop stopColor="#cbd7ae" stopOpacity="0.5" />
            <stop offset="1" stopColor="#f8f6ee" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="workflow-hill-front" x1="480" y1="90" x2="480" y2="410" gradientUnits="userSpaceOnUse">
            <stop stopColor="#dee5c8" stopOpacity="0.38" />
            <stop offset="1" stopColor="#f8f6ee" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M540 165C715 160 855 48 1045 36C1210 26 1340 82 1440 135V420H0V220C145 145 350 170 540 165Z"
          fill="url(#workflow-hill-back)"
        />
        <path
          d="M0 245C175 135 340 140 535 210C735 282 910 112 1150 96C1285 88 1370 132 1440 175V420H0V245Z"
          fill="url(#workflow-hill-front)"
        />
      </svg>
      <div className={`${styles.container} ${styles.workflowContent}`}>
        <div className={styles.workflowHeader} data-reveal>
          <h2 className={styles.heading} id="process-heading">
            Dari foto ke verifikasi.
          </h2>
          <svg className={styles.workflowAccent} viewBox="0 0 240 14" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="workflow-stroke">
                <stop stopColor="#b5c994" />
                <stop offset="1" stopColor="#dde5c8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M4 10C64 0 145 2 236 6" stroke="url(#workflow-stroke)" strokeWidth="6" strokeLinecap="round" />
          </svg>
        </div>
        <ol className={styles.steps} role="list" data-reveal-group>
          {steps.map(({ icon: Icon, title, description }, index) => (
            <li key={title} data-reveal-item>
              <span className={styles.stepIcon} aria-hidden="true">
                <Icon size={42} strokeWidth={1.7} />
                {index === 0 && <MapPin className={styles.stepMapPin} size={24} strokeWidth={1.7} />}
              </span>
              <h3 className={styles.stepTitle}>{title}</h3>
              <p className={styles.stepDescription}>{description}</p>
            </li>
          ))}
        </ol>
        <div className={styles.roles}>
          <h3 className={styles.rolesHeading} data-reveal>
            Siapa yang memakai VECTOR?
          </h3>
          <ul className={styles.roleList} role="list" data-reveal-group>
            {roles.map(({ icon: Icon, title, description }) => (
              <li key={title} className={styles.roleCard} data-reveal-item>
                <span className={styles.roleIcon} aria-hidden="true">
                  <Icon size={34} strokeWidth={1.7} />
                </span>
                <div className={styles.roleBody}>
                  <h4 className={styles.roleTitle}>{title}</h4>
                  <p className={styles.roleDescription}>{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
