import type { ReactNode } from "react";
import { Barlow_Semi_Condensed } from "next/font/google";
import { Brand } from "./brand";

const barlow = Barlow_Semi_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-dashboard-heading",
});

export function DashboardShell({
  navigation,
  links,
  identity,
  search,
  controls,
  children,
}: {
  navigation: ReactNode;
  links: ReactNode;
  identity: ReactNode;
  search: ReactNode;
  controls: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`dashboard-theme dashboard-shell ${barlow.variable}`}>
      <a className="dashboard-skip" href="#dashboard-content">
        Lewati ke konten
      </a>
      <aside className="dashboard-rail">
        <div className="dashboard-brand">
          <Brand subtitle={null} />
        </div>
        {navigation}
        <div className="dashboard-rail-links">{links}</div>
      </aside>
      <div className="dashboard-body">
        <header className="dashboard-top">
          <div className="dashboard-top-search">{search}</div>
          <div className="dashboard-controls">
            {controls}
            <div className="dashboard-identity">{identity}</div>
          </div>
        </header>
        <main className="dashboard-content" id="dashboard-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
