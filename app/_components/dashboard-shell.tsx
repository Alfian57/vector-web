"use client";

import type { ReactNode } from "react";
import { Barlow_Semi_Condensed } from "next/font/google";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Brand } from "./brand";
import { useSidebarCollapse } from "./use-sidebar-collapse";

const barlow = Barlow_Semi_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-dashboard-heading",
});

export function DashboardShell({
  navigation,
  action,
  collapsible = false,
  links,
  search,
  controls,
  children,
}: {
  navigation: ReactNode;
  action?: ReactNode;
  collapsible?: boolean;
  links: ReactNode;
  search: ReactNode;
  controls: ReactNode;
  children: ReactNode;
}) {
  const { collapsed, toggleCollapsed } = useSidebarCollapse();
  const toggleLabel = collapsed ? "Buka sidebar" : "Tutup sidebar";
  return (
    <div className={`dashboard-theme dashboard-shell ${barlow.variable}`} data-sidebar-collapsed={collapsible && collapsed || undefined}>
      <a className="dashboard-skip" href="#dashboard-content">
        Lewati ke konten
      </a>
      <aside className="dashboard-rail" id="dashboard-sidebar">
        <div className="dashboard-brand">
          <Brand />
        </div>
        {action}
        {navigation}
        <div className="dashboard-rail-links">{links}</div>
      </aside>
      <div className="dashboard-body">
        <header className="dashboard-top">
          {collapsible ? (
            <div className="dashboard-top-start">
              <button
                type="button"
                className="dashboard-sidebar-toggle"
                aria-label={toggleLabel}
                title={toggleLabel}
                aria-expanded={!collapsed}
                aria-controls="dashboard-sidebar"
                onClick={toggleCollapsed}
              >
                {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
              </button>
              {search}
            </div>
          ) : search}
          <div className="dashboard-controls">{controls}</div>
        </header>
        <main className="dashboard-content" id="dashboard-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
