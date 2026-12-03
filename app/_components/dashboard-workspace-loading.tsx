"use client";

import { Fragment } from "react";
import type { PageSkeletonKind } from "./dashboard-state";
import { DashboardPageSkeleton } from "./dashboard-state";
import { DashboardShell } from "./dashboard-shell";

type LoadingWorkspace = "radar" | "officer" | "admin" | "profile";

const navigationGroups: Record<LoadingWorkspace, readonly number[]> = {
  radar: [2, 1],
  officer: [1, 1, 2],
  admin: [1, 2, 1],
  profile: [1, 1, 1, 1],
};

function LoadingNavigation({ workspace }: { workspace: LoadingWorkspace }) {
  const groups = navigationGroups[workspace];
  const threeItems = groups.reduce((total, count) => total + count, 0) === 3;

  return (
    <nav
      className={`dashboard-nav dashboard-shell-loading-nav${threeItems ? " dashboard-nav--three" : ""}`}
      aria-hidden="true"
    >
      {groups.map((count, groupIndex) => (
        <Fragment key={groupIndex}>
          <span className="dashboard-nav-group-label dashboard-shell-loading-group">
            <i className="dashboard-shell-loading-placeholder" />
          </span>
          {Array.from({ length: count }, (_, itemIndex) => (
            <span className="dashboard-shell-loading-nav-item" key={`${groupIndex}-${itemIndex}`}>
              <i className="dashboard-shell-loading-placeholder" />
              <i className="dashboard-shell-loading-placeholder" />
            </span>
          ))}
        </Fragment>
      ))}
    </nav>
  );
}

export function DashboardWorkspaceLoading({
  label,
  workspace,
  kind = "generic",
}: {
  label: string;
  workspace: LoadingWorkspace;
  kind?: PageSkeletonKind;
}) {
  return (
    <DashboardShell
      navigation={<LoadingNavigation workspace={workspace} />}
      links={
        <div className="dashboard-workspace-links dashboard-shell-loading-links" aria-hidden="true">
          <i className="dashboard-shell-loading-placeholder" />
          <i className="dashboard-shell-loading-placeholder" />
        </div>
      }
      search={
        <div className="dashboard-shell-loading-search" aria-hidden="true">
          <i className="dashboard-shell-loading-placeholder" />
          <i className="dashboard-shell-loading-placeholder" />
          <i className="dashboard-shell-loading-placeholder" />
        </div>
      }
      identity={
        <span className="dashboard-shell-loading-account" aria-hidden="true">
          <i className="dashboard-shell-loading-placeholder" />
          <span>
            <i className="dashboard-shell-loading-placeholder" />
            <i className="dashboard-shell-loading-placeholder" />
          </span>
        </span>
      }
      controls={
        workspace !== "admin" && workspace !== "profile" && (
          <>
            <i className="dashboard-shell-loading-status dashboard-shell-loading-placeholder" aria-hidden="true" />
            {workspace === "radar" && (
              <i className="dashboard-shell-loading-icon dashboard-shell-loading-placeholder" aria-hidden="true" />
            )}
          </>
        )
      }
    >
      <DashboardPageSkeleton label={label} kind={kind} />
    </DashboardShell>
  );
}
