import { DialCodeSelect } from "../../../components/ui/DialCodeSelect";
import type { CountryCode } from "../../../services/countryCodes";
import { IMPORT_COLUMNS, IMPORT_MAX_BYTES, IMPORT_MAX_ROWS } from "./importModel";
import { DataTable, type TableCell } from "../components/Table";
import styles from "./ImportFormatPanel.module.css";

const COLUMN_ROWS: TableCell[][] = IMPORT_COLUMNS.map((column) => [
  { text: column.header, quiet: true },
  { text: column.required ? "Yes" : "No" },
  { text: column.rule },
]);

type ImportFormatPanelProps = {
  countries: CountryCode[];
  dialCode: string;
  onDialCodeChange: (dialCode: string) => void;
  disabled: boolean;
};

/**
 * What the sheet must look like, shown before upload. Also the place for the
 * phone country (one for the whole sheet).
 */
export function ImportFormatPanel({
  countries,
  dialCode,
  onDialCodeChange,
  disabled,
}: ImportFormatPanelProps) {
  return (
    <div className={styles.panel}>
      <p className={styles.lead}>
        Use one header row, then one customer per row. Column names are not case-sensitive. Extra
        columns are ignored.
      </p>
      <DataTable
        label="Customer import columns table"
        columns={["Column", "Needed", "What to enter"]}
        rows={COLUMN_ROWS}
        empty=""
      />

      <ul className={styles.rules}>
        <li>
          Fetch location uses every filled address part: address, city, state and pincode. Filling
          city and state improves the match.
        </li>
        <li>
          If a phone has no dial code, the country below applies to the whole sheet. A dial code in
          the row wins.
        </li>
        <li>Blank latitude and longitude are fine. The row is saved, and it has no map pin.</li>
        <li>
          A phone that already exists for this company updates that customer. Only the cells you
          fill in change.
        </li>
        <li>
          Limits: {IMPORT_MAX_ROWS} rows, {IMPORT_MAX_BYTES / (1024 * 1024)} MB, .xlsx or .csv.
        </li>
      </ul>

      <div className={styles.country}>
        <p className={styles.countryLabel}>Country for phones without a dial code</p>
        <DialCodeSelect
          id="import-dial-code"
          name="importDialCode"
          countries={countries}
          value={dialCode}
          onChange={onDialCodeChange}
          disabled={disabled}
          standalone
        />
        <p className={styles.countryHelp}>
          Used only when a row&apos;s phone has no +country code. A code in the row wins.
        </p>
      </div>
    </div>
  );
}
