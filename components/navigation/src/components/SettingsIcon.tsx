import { StatusIndicator } from "@rbx/foundation-ui";
import NavIcon from "./NavIcon";

export default function SettingsIcon({
  accountNotificationCount = 0,
}: {
  accountNotificationCount?: number;
}) {
  return (
    <span id="settings-icon" className="nav-settings-icon rbx-menu-item" aria-hidden="true">
      <NavIcon name="icon-regular-gear" size="XLarge" id="nav-settings" />
      {accountNotificationCount > 0 && (
        <StatusIndicator
          variant="Numeric"
          value={String(accountNotificationCount)}
          className="absolute top-[0] right-[0] [transform:translate(25%,-25%)]"
        />
      )}
    </span>
  );
}
