import { useTranslation } from "react-i18next";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/menu";
import type { ActivityEntry } from "@/features/activity-templates/lib/list-entries";

type ActivityDropdownProps = {
  entries: ActivityEntry[];
  onSelect: (entry: ActivityEntry) => void;
};

function ActivityDropdown({ entries, onSelect }: ActivityDropdownProps) {
  const { t } = useTranslation();

  const activityTypeEntries = entries.filter(
    (e) => e.source === "activity_type",
  );
  const generalActivityEntries = entries.filter(
    (e) => e.source === "general_activity",
  );

  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide">
          {t("tasks:activityCreation.dropdown.activities")}
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      {activityTypeEntries.map((entry) => (
        <DropdownMenuItem
          key={entry.id}
          onClick={() => onSelect(entry)}
          className="h-8 rounded-md text-sm"
        >
          <span className="inline-flex w-5 shrink-0 items-center justify-center">
            {entry.icon}
          </span>
          <span className="truncate">{entry.label}</span>
          <span className="ml-auto text-[10px] text-muted-foreground">
            #{entry.hashPrefix}
          </span>
        </DropdownMenuItem>
      ))}

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide">
          {t("tasks:activityCreation.dropdown.generalActivities")}
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      {generalActivityEntries.map((entry) => (
        <DropdownMenuItem
          key={entry.id}
          onClick={() => onSelect(entry)}
          className="h-8 rounded-md text-sm"
        >
          <span className="inline-flex w-5 shrink-0 items-center justify-center">
            {entry.icon}
          </span>
          <span className="truncate">{entry.label}</span>
          <span className="ml-auto text-[10px] text-muted-foreground">
            #{entry.hashPrefix}
          </span>
        </DropdownMenuItem>
      ))}
    </>
  );
}

export default ActivityDropdown;
