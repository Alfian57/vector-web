import Link from "next/link";
import { homePath } from "@/lib/routes";
import Image from "next/image";
import { tw } from "@/lib/tw";

export function Brand({ onVideo = false, subtitle }: { onVideo?: boolean; subtitle?: string | null }) {
  const caption = subtitle === undefined ? (!onVideo ? "Radar hama tanaman" : undefined) : subtitle || undefined;

  return (
    <Link
      href={homePath}
      className={tw(onVideo ? "brand focus-visible:outline-accent" : "brand")}
      aria-label="VECTOR, beranda"
    >
      <span className={tw("brand-mark")} aria-hidden="true">
        <Image
          src="/logo-vector-tunas.webp"
          alt=""
          width={43}
          height={43}
          style={onVideo ? { filter: "var(--brand-logo-filter, brightness(0) invert(1))" } : undefined}
          unoptimized
        />
      </span>
      <span className={onVideo ? "text-white" : undefined}>
        <strong>VECTOR</strong>
        {caption && <small className={onVideo ? "!text-white/80" : undefined}>{caption}</small>}
      </span>
    </Link>
  );
}
