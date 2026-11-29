import { DialCodeSelect } from "../../../../components/ui/DialCodeSelect";
import { TextInput } from "../../../../components/ui/TextInput";
import type { CountryCode } from "../../../../services/countryCodes";
import { EmailGlyph, PhoneGlyph, TabSupportGlyph } from "../configGlyphs";
import type { LastChange } from "../configApi";
import { splitPhone } from "../configRules";
import { AuditLine } from "./AuditLine";
import type { FieldApi } from "./LifecycleCard";
import { SettingsCard } from "./SettingsCard";
import styles from "./SupportCard.module.css";

/** Support email + phone shown on the app's update and blocked screens. */
export function SupportCard({
  fields,
  countries,
  lastChange,
}: {
  fields: FieldApi;
  countries: CountryCode[];
  lastChange: LastChange | null;
}) {
  const { dial, number } = splitPhone(fields.values["support.phone"], countries);
  const setPhone = (d: string, n: string) =>
    fields.onChange("support.phone", `${d}${n.replace(/[^\d ]/g, "")}`);
  return (
    <SettingsCard
      id="support-title"
      title="Support contacts"
      subtitle="Users see these on the update and blocked screens, so they know who to reach."
      glyph={<TabSupportGlyph size={26} />}
      audit={<AuditLine change={lastChange} />}
    >
      <input type="hidden" name="support.phone" value={fields.values["support.phone"]} />
      <div className={styles.grid}>
        <TextInput
          id="config-support-email"
          name="support.email"
          label="Support email"
          variant="floating"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={fields.values["support.email"]}
          onChange={(v) => fields.onChange("support.email", v)}
          hint="Where users write when they are stuck."
          error={fields.errorFor("support.email")}
          prefix={
            <span className={styles.glyph}>
              <EmailGlyph />
            </span>
          }
        />
        <TextInput
          id="config-support-phone-number"
          label="Support phone"
          variant="floating"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={number}
          onChange={(v) => setPhone(dial, v)}
          hint="A line someone answers during working hours."
          error={fields.errorFor("support.phone")}
          prefix={
            <DialCodeSelect
              id="config-support-dial"
              name="support.dialView"
              countries={countries}
              value={dial}
              onChange={(d) => setPhone(d, number)}
              compact
            />
          }
          trailing={
            <span className={styles.glyph}>
              <PhoneGlyph />
            </span>
          }
        />
      </div>
    </SettingsCard>
  );
}
