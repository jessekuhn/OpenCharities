import { useTranslations } from "next-intl";
import { ROLES, type Role } from "@/features/auth/roles";

/** Native select with the three roles (US-33); plain labels, no jargon. */
export function RoleSelect({ id, defaultValue, label }: { id: string; defaultValue: Role; label: string }) {
  const t = useTranslations("Team");
  return (
    <select id={id} name="role" defaultValue={defaultValue} className="oc-input" aria-label={label}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {t(`roles.${r}`)}
        </option>
      ))}
    </select>
  );
}
