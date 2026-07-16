import { PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ActivityEntry } from "@/features/activity-templates/lib/list-entries";
import { listActivityEntries } from "@/features/activity-templates/lib/list-entries";
import type {
  ActivityType,
  GeneralActivity,
} from "@/features/activity-templates/lib/schema";
import useActivityTemplates from "@/hooks/queries/global-dashboard/use-activity-templates";
import type { ProjectWithTasks } from "@/types/project";
import ActivityDropdown from "./activity-dropdown";
import ActivityModal from "./activity-modal";
import ModalityPicker from "./modality-picker";

type Props = {
  project: ProjectWithTasks | null;
};

type SelectedActivityState =
  | { kind: "chosen"; activity: ActivityType | GeneralActivity }
  | { kind: "awaiting-modality"; activity: ActivityType }
  | {
      kind: "ready";
      activity: ActivityType | GeneralActivity;
      modality?: string;
    };

function hasTodoColumn(project: ProjectWithTasks): boolean {
  return project.columns.some(
    (column) => column.slug === "to-do" && column.isFinal === false,
  );
}

function ActivityCreateButton({ project }: Props) {
  const { t } = useTranslation();
  const { data: templates } = useActivityTemplates();

  const [open, setOpen] = useState(false);
  const [modalityOpen, setModalityOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [state, setState] = useState<SelectedActivityState | null>(null);

  const entries = useMemo(
    () => (templates ? listActivityEntries(templates) : []),
    [templates],
  );

  const disabledReason: "noProject" | "noToDoColumn" | null = (() => {
    if (!project) return "noProject";
    if (!hasTodoColumn(project)) return "noToDoColumn";
    return null;
  })();

  const isDisabled = disabledReason !== null;

  const tooltipText = disabledReason
    ? disabledReason === "noProject"
      ? t("tasks:activityCreation.button.disabledTooltip.noProject")
      : t("tasks:activityCreation.button.disabledTooltip.noToDoColumn")
    : t("tasks:activityCreation.button.tooltip");

  const findActivity = (
    entry: ActivityEntry,
  ): ActivityType | GeneralActivity | undefined => {
    if (!templates) return undefined;
    if (entry.source === "activity_type") {
      return templates.activity_types.find((a) => a.id === entry.id);
    }
    return templates.general_activities.find((a) => a.id === entry.id);
  };

  const handleSelect = (entry: ActivityEntry) => {
    setOpen(false);
    const activity = findActivity(entry);
    if (!activity) return;
    if ("has_modality" in activity && activity.has_modality) {
      setState({ kind: "awaiting-modality", activity });
      setModalityOpen(true);
    } else {
      setState({ kind: "ready", activity });
      setModalOpen(true);
    }
  };

  const handleModalitySelect = (modalityId: string) => {
    setModalityOpen(false);
    if (!state || state.kind !== "awaiting-modality") return;
    setState({ kind: "ready", activity: state.activity, modality: modalityId });
    setModalOpen(true);
  };

  const modalityLabels =
    state?.kind === "awaiting-modality" && state.activity.modalities
      ? Object.entries(state.activity.modalities).map(([id, m]) => ({
          id,
          label: m.label,
        }))
      : [];

  if (isDisabled) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground opacity-50 cursor-not-allowed"
            >
              <PlusIcon className="h-3 w-3" />
              {t("tasks:activityCreation.button.label")}
            </button>
          }
        />
        <TooltipContent>{tooltipText}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            >
              <PlusIcon className="h-3 w-3" />
              {t("tasks:activityCreation.button.label")}
            </button>
          }
        />
        <DropdownMenuContent className="w-72" align="end">
          <ActivityDropdown entries={entries} onSelect={handleSelect} />
        </DropdownMenuContent>
      </DropdownMenu>

      <ModalityPicker
        open={modalityOpen}
        modalityLabels={modalityLabels}
        onSelect={handleModalitySelect}
        onCancel={() => {
          setModalityOpen(false);
          setState(null);
        }}
      />

      {state?.kind === "ready" && project && templates && (
        <ActivityModal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setState(null);
          }}
          templates={templates}
          activity={state.activity}
          modality={state.modality}
          projectId={project.id}
        />
      )}
    </>
  );
}

export default ActivityCreateButton;
