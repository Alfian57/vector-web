import type { ReactNode } from "react";

export function DashboardPageHeading({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: ReactNode;
  back?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="dashboard-staff-heading">
      {back && <div className="dashboard-staff-back">{back}</div>}
      <div className="dashboard-staff-heading-copy">
        <h1>{title}</h1>
        {description && <div className="dashboard-staff-description">{description}</div>}
      </div>
      {actions && <div className="dashboard-staff-actions">{actions}</div>}
    </header>
  );
}
