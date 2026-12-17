import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import {
  ActivitySection,
  AuditSection,
  InvitesSection,
  ModerationsSection,
  NotificationsSection,
  OfficesSection,
  ReportsSection,
  SkillsSection,
} from "./DossierSections";

// The dossier's smaller dataset cards: chips, fallback rows, footer sources
// and the empty states for each of them.

afterEach(cleanup);

describe("DossierSections: skills, invites and corrections", () => {
  it("lists skills as chips with a count, and says when none exist", () => {
    const view = render(<SkillsSection skills={["AC Service", "Wiring"]} />);
    expect(screen.getByText("AC Service")).toBeInTheDocument();
    expect(screen.getByText("Wiring")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    view.rerender(<SkillsSection skills={[]} />);
    expect(screen.getByText("No skills added yet.")).toBeInTheDocument();
    expect(screen.queryByText("AC Service")).toBeNull();
  });

  it("renders invitations with No Name/fallback role and chooses the footer source", () => {
    const invite = {
      name: null,
      phone: "9876543210",
      company: "Acme",
      role: "employee",
      status: "invited",
    };
    const view = render(<InvitesSection invites={[invite]} total={3} invitedBy="Asha" />);
    expect(screen.getByText("No Name")).toBeInTheDocument();
    expect(screen.getByText("Employee")).toBeInTheDocument();
    expect(screen.getByText("Invited by Asha")).toBeInTheDocument();
    expect(screen.queryByText("And 2 more invitations")).toBeNull();
    view.rerender(<InvitesSection invites={[invite]} total={3} invitedBy={null} />);
    expect(screen.getByText("And 2 more invitations")).toBeInTheDocument();
  });

  it("renders attendance corrections with dash fallbacks and its empty state", () => {
    const view = render(
      <ModerationsSection corrections={[{ workDate: "2026-11-20", employee: null, note: null }]} />,
    );
    expect(within(screen.getByRole("table")).getAllByText("—")).toHaveLength(2);
    expect(screen.getByText("1")).toBeInTheDocument();
    view.rerender(<ModerationsSection corrections={[]} />);
    expect(screen.getByText("No attendance changes recorded.")).toBeInTheDocument();
  });
});

describe("DossierSections: notifications, audit, activity, reports and offices", () => {
  it("renders notifications with read fallbacks and capped footer", () => {
    render(
      <NotificationsSection
        total={4}
        notifications={[
          {
            event: "leave_submitted",
            summary: null,
            read: null,
            pushed: null,
            createdAt: null,
          },
          {
            event: "job_approved",
            summary: "JOB-9 approved",
            read: "2026-11-20T06:00:00Z",
            pushed: null,
            createdAt: "2026-11-19T06:00:00Z",
          },
        ]}
      />,
    );
    expect(screen.getByText("Leave submitted")).toBeInTheDocument();
    expect(screen.getByText("Not Read Yet")).toBeInTheDocument();
    expect(screen.getByText("Job approved")).toBeInTheDocument();
    expect(screen.getByText("And 2 more notifications")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("—").length).toBeGreaterThanOrEqual(2);
  });

  it("renders audit rows with actor wording and capped footer", () => {
    render(
      <AuditSection
        total={3}
        rows={[
          { action: "promoted", isActor: true, createdAt: null },
          { action: "disabled", isActor: false, createdAt: null },
        ]}
      />,
    );
    expect(screen.getByText("Changed by this person.")).toBeInTheDocument();
    expect(screen.getByText("Changed for this person.")).toBeInTheDocument();
    expect(screen.getByText("And 1 more changes")).toBeInTheDocument();
  });

  it("renders recent activity with humanised events and job fallback", () => {
    render(
      <ActivitySection
        total={2}
        rows={[
          { event: "job_created", jobNumber: null, createdAt: null },
          { event: "check_in", jobNumber: "JOB-2", createdAt: null },
        ]}
      />,
    );
    expect(screen.getByText("Job created")).toBeInTheDocument();
    expect(screen.getByText("Check in")).toBeInTheDocument();
    expect(screen.getByText("JOB-2")).toBeInTheDocument();
  });

  it("renders reports with humanised types and capped footer", () => {
    render(
      <ReportsSection
        total={3}
        rows={[{ type: "technician_job_activity", status: "failed", createdAt: null }]}
      />,
    );
    expect(screen.getByText("Technician job activity")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("And 2 more reports")).toBeInTheDocument();
  });

  it("renders office assignments with formatted distance, fallbacks and empty state", () => {
    const view = render(
      <OfficesSection
        offices={[
          { name: "Head Office", address: null, radius: 1500, valid: null },
          { name: "Branch", address: "MG Road", radius: null, valid: "2026-12-31" },
        ]}
      />,
    );
    expect(screen.getByText("Head Office")).toBeInTheDocument();
    expect(screen.getByText("1.5 km")).toBeInTheDocument();
    expect(screen.getByText("MG Road")).toBeInTheDocument();
    expect(screen.getByText("2026-12-31")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("—")).toHaveLength(3);
    view.rerender(<OfficesSection offices={[]} />);
    expect(screen.getByText("No office has been assigned.")).toBeInTheDocument();
  });
});
