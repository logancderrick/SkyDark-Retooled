/**
 * Left sidebar for Settings sub-navigation (General, Calendar, Display, Lock, Developer).
 * Matches Skydark two-column settings layout.
 */

import {
  GeneralIcon,
  CalendarSettingsIcon,
  DisplayIcon,
  LockIcon,
  DeveloperIcon,
} from "./SettingsIcons";

export type SettingsSectionId = "general" | "calendar" | "display" | "lock" | "developer";

interface NavItem {
  id: SettingsSectionId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { id: "general", label: "General", Icon: GeneralIcon },
  { id: "calendar", label: "Calendar", Icon: CalendarSettingsIcon },
  { id: "display", label: "Display", Icon: DisplayIcon },
  { id: "lock", label: "Lock", Icon: LockIcon },
  { id: "developer", label: "Developer", Icon: DeveloperIcon },
];

interface SettingsSidebarProps {
  activeId: SettingsSectionId;
  onSelect: (id: SettingsSectionId) => void;
}

export default function SettingsSidebar({ activeId, onSelect }: SettingsSidebarProps) {
  return (
    <aside
      className="flex-shrink-0 w-full max-sm:border-b max-sm:py-2 sm:self-start sm:sticky sm:top-0 sm:w-52 sm:max-h-full sm:overflow-y-auto sm:border-r sm:border-b rounded-br-card border-skydark-border bg-skydark-surface-elevated py-6 pl-3 sm:pl-4 pr-2"
      aria-label="Settings navigation"
    >
      <h2 className="max-sm:hidden text-base font-semibold text-skydark-text mb-1 text-left">Settings</h2>
      <nav className="sm:mt-4 flex gap-0.5 items-start w-full max-sm:flex-row max-sm:overflow-x-auto sm:flex-col" aria-label="Settings sections">
        {navItems.map(({ id, label, Icon }) => {
          const isActive = activeId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`
                flex items-center gap-3 sm:w-full max-sm:shrink-0 rounded-lg min-h-[44px] py-2.5 pl-3 pr-3 text-left text-sm font-medium transition-colors !justify-start
                ${isActive
                  ? "bg-skydark-accent-bg text-skydark-accent"
                  : "text-skydark-text-secondary hover:bg-skydark-surface-muted hover:text-skydark-text"}
              `}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className="shrink-0 text-inherit" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
