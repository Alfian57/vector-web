import type { ObservedWeek } from "@/lib/domain";

const day = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const number = new Intl.NumberFormat("id-ID");
const compactNumber = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

export function WeeklyBarChart({ weeks }: { weeks: readonly ObservedWeek[] }) {
  const peak = Math.max(1, ...weeks.map((week) => week.count));

  return (
    <ol>
      {weeks.map((week) => (
        <li key={week.startOn}>
          <div className="dashboard-field-trend-track">
            <div className="dashboard-field-trend-bar" style={{ height: `${(week.count / peak) * 100}%` }}>
              <strong title={`${number.format(week.count)} laporan`}>
                <span aria-hidden="true">
                  {week.count >= 1000 ? compactNumber.format(week.count) : number.format(week.count)}
                </span>
                <span className="sr-only">{number.format(week.count)} laporan</span>
              </strong>
            </div>
          </div>
          <span className="sr-only">
            {day.format(new Date(week.startOn))} sampai {day.format(new Date(week.endOn))}
          </span>
          <span aria-hidden="true">{day.format(new Date(week.startOn))}</span>
        </li>
      ))}
    </ol>
  );
}
