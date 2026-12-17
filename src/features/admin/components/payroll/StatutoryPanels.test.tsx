import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { MemberRow } from "../../companyApi";
import type { PayrollEsiConfigListView, PayrollPfConfigView } from "../../payrollViews";
import { fake, member, renderRouted, resetFake } from "../../../../testing/extrasKit";
import type { ExtrasActionResult } from "../../extrasAction";
import { StatutoryPanel } from "./StatutoryPanel";
import { DeductionSections } from "./DeductionSections";
import { EsiSection } from "./EsiSection";

afterEach(resetFake);

const EMPTY_PF = {
  membershipIds: [],
  configuredMembershipIds: [],
  missingPfAccountMembershipIds: [],
  missingUanMembershipIds: [],
  missingBothMembershipIds: [],
};

const COVERED: PayrollPfConfigView = {
  effectiveFrom: "2026-01-01",
  covered: true,
  updatedAt: "2026-01-01T00:00:00Z",
};

const ESI_CONFIG: PayrollEsiConfigListView = {
  rows: [],
  defaults: {
    employeeRate: "0.7500",
    employerRate: "3.2500",
    wageCeiling: "21000.00",
    dailyWageExemption: "176.00",
    wageBase: "basic",
    rounding: "up",
  },
};

describe("StatutoryPanel: failed reads and empty/nameless rosters", () => {
  it("renders the failed card when the members read is not ok", () => {
    renderRouted(
      <StatutoryPanel
        members={{ ok: false }}
        pfRows={{ ok: true, data: [] }}
        pfExclusions={{ ok: true, data: EMPTY_PF }}
      />,
    );
    expect(screen.getByText("We could not load the government deduction settings.")).toBeTruthy();
  });

  it("names the empty pay roster in the exclusions dialog", () => {
    renderRouted(
      <StatutoryPanel
        members={{ ok: true, data: [] }}
        pfRows={{ ok: true, data: [COVERED] }}
        pfExclusions={{ ok: true, data: EMPTY_PF }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Manage exclusions/ }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("No one on the pay roster yet")).toBeTruthy();
    expect(
      within(dialog).getByText("Employees appear here once they are active on payroll."),
    ).toBeTruthy();
  });

  it("initialises a nameless roster row with a question-mark avatar", () => {
    const nameless = { ...member("u-a", "Asha V", "m-a"), name: null } as MemberRow;
    renderRouted(
      <StatutoryPanel
        members={{ ok: true, data: [nameless] }}
        pfRows={{ ok: true, data: [COVERED] }}
        pfExclusions={{
          ok: true,
          data: { ...EMPTY_PF, configuredMembershipIds: ["m-a"] },
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Manage exclusions/ }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("No name")).toBeTruthy();
    expect(within(dialog).getAllByText("?").length).toBeGreaterThan(0);
  });
});

describe("DeductionSections: the override card only when the month allows it", () => {
  function sections(overrideAllowed: boolean) {
    return (
      <DeductionSections
        month="2026-11"
        overrideAllowed={overrideAllowed}
        overrides={{ ok: true, data: [] }}
        heads={{ ok: true, data: [] }}
        members={{ ok: true, data: [] }}
        pfRows={{ ok: true, data: [] }}
        pfExclusions={{ ok: true, data: EMPTY_PF }}
        esiConfig={{ ok: true, data: ESI_CONFIG }}
        esiExclusions={{
          ok: true,
          data: {
            membershipIds: [],
            configuredMembershipIds: [],
            missingEsiNumberMembershipIds: [],
          },
        }}
      />
    );
  }

  it("omits the one-off override card when the month cannot take it", () => {
    renderRouted(sections(false));
    expect(screen.queryByText("Change a government deduction")).toBeNull();
  });

  it("offers the one-off override card when the month allows it", () => {
    renderRouted(sections(true));
    expect(screen.getByText("Change a government deduction")).toBeTruthy();
  });
});

describe("Statutory exclusions: a checkbox change before the dialog seeds drafts", () => {
  it("leaves the PF draft state untouched when drafts are still null", () => {
    const configured = { ...member("u-a", "Asha V", "m-a"), isOwner: false } as MemberRow;
    renderRouted(
      <StatutoryPanel
        members={{ ok: true, data: [configured] }}
        pfRows={{ ok: true, data: [COVERED] }}
        pfExclusions={{
          ok: true,
          data: { ...EMPTY_PF, configuredMembershipIds: ["m-a"] },
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText("Do not deduct PF from Asha V"));
    expect(screen.getByLabelText("Do not deduct PF from Asha V")).not.toBeChecked();
  });

  it("leaves the ESI draft state untouched when drafts are still null", () => {
    const configured = { ...member("u-a", "Asha V", "m-a"), isOwner: false } as MemberRow;
    renderRouted(
      <EsiSection
        members={{ ok: true, data: [configured] }}
        esiConfig={{
          ok: true,
          data: {
            defaults: ESI_CONFIG.defaults,
            rows: [
              {
                effectiveFrom: "2026-01-01",
                covered: true,
                employeeRate: "0.7500",
                employerRate: "3.2500",
                wageCeiling: "21000.00",
                dailyWageExemption: "176.00",
                wageBase: "basic",
                rounding: "up",
                updatedAt: "2026-01-01T00:00:00Z",
              },
            ],
          },
        }}
        esiExclusions={{
          ok: true,
          data: {
            membershipIds: [],
            configuredMembershipIds: ["m-a"],
            missingEsiNumberMembershipIds: [],
          },
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText("Do not deduct ESI from Asha V"));
    expect(screen.getByLabelText("Do not deduct ESI from Asha V")).not.toBeChecked();
  });
});

describe("EsiSection: rules dialog holds its cancel while saving", () => {
  it("prevents a native cancel while the rules save posts", async () => {
    let release: () => void = () => {};
    fake.gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    fake.result = { kind: "esi-config-save", state: "done" } as unknown as ExtrasActionResult;
    const configured = { ...member("u-a", "Asha V", "m-a"), isOwner: false } as MemberRow;
    renderRouted(
      <EsiSection
        members={{ ok: true, data: [configured] }}
        esiConfig={{
          ok: true,
          data: {
            defaults: ESI_CONFIG.defaults,
            rows: [
              {
                effectiveFrom: "2026-01-01",
                covered: true,
                employeeRate: "0.7500",
                employerRate: "3.2500",
                wageCeiling: "21000.00",
                dailyWageExemption: "176.00",
                wageBase: "basic",
                rounding: "up",
                updatedAt: "2026-01-01T00:00:00Z",
              },
            ],
          },
        }}
        esiExclusions={{
          ok: true,
          data: {
            membershipIds: [],
            configuredMembershipIds: ["m-a"],
            missingEsiNumberMembershipIds: [],
          },
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "ESI rules" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save rules" }));
    await within(dialog).findByRole("button", { name: "Saving…" });

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);

    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeNull());
  });
});
