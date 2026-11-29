"use client";

import { ImageOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ReportThumbnail({ photo, reportId, alt }: { photo?: Blob; reportId?: string; alt: string }) {
  const image = useRef<HTMLImageElement>(null);
  const [failedSource, setFailedSource] = useState<Blob | string>();
  const source = photo ?? reportId;
  const failed = !source || failedSource === source;

  useEffect(() => {
    if (!photo || failed || !image.current) return;
    const url = URL.createObjectURL(photo);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo, failed]);

  return (
    <span className="report-thumbnail">
      {failed ? (
        <span className="report-thumbnail-unavailable" role="img" aria-label="Foto laporan tidak tersedia">
          <ImageOff size={22} aria-hidden="true" />
          <span>Foto tidak tersedia</span>
        </span>
      ) : (
        // The local Blob and authenticated, private photo endpoint must bypass the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={image}
          src={photo ? undefined : `/api/reports/${reportId}/photo`}
          alt={alt}
          width={96}
          height={96}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSource(source)}
        />
      )}
    </span>
  );
}
