import { ArrowRight } from "lucide-react";
import { radarPath, radarReportsPath } from "@/lib/routes";

export function AlertDestinations() {
  return (
    <div className="farmer-alert-links">
      <a href={radarPath}>
        Periksa radar <ArrowRight size={14} aria-hidden="true" />
      </a>
      <a href={radarReportsPath}>
        Laporan saya <ArrowRight size={14} aria-hidden="true" />
      </a>
    </div>
  );
}
