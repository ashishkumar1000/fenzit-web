import { useRouteLoaderData } from "react-router";
import type { adminLoader } from "./adminLoader";
import type { MemberRow } from "./companyApi";
import type { DropdownOption } from "./components/Dropdown";

/** Why a row in a pay picker is greyed out (Plan 28-20). */
export const PAY_BLOCKED_REASON = "Only the first admin above them or the owner can change this";

/** The signed-in person's id, from the console layout loader; "" when unknown. */
export function useCallerId(): string {
  const layout = useRouteLoaderData<typeof adminLoader>("admin");
  return layout?.status === "ok" ? layout.userId : "";
}

/** Everyone payroll tracks: any member except the owner (Plan 28-20). */
export function isPayTracked(member: Pick<MemberRow, "isOwner">): boolean {
  return member.isOwner !== true;
}

/** A pay picker's people: tracked, never the caller, plus the picker's own status rule. */
export function payRoster(
  members: MemberRow[],
  callerId: string,
  statusOk: (status: MemberRow["status"]) => boolean,
): MemberRow[] {
  return members.filter((m) => isPayTracked(m) && m.userId !== callerId && statusOk(m.status));
}

/** A picker option; a person the caller may not pay-edit is disabled with the reason. */
export function payOption(m: MemberRow, value: string): DropdownOption {
  const blocked = m.canEditPay === false;
  return {
    value,
    label: m.name ?? "No Name",
    meta: m.employeeCode,
    ...(blocked ? { disabled: true, disabledReason: PAY_BLOCKED_REASON } : {}),
  };
}
