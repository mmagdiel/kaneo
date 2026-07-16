import { CalendarIcon, PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { expandActivity } from "@/features/activity-creation/lib/expand-activity";
import { computeSubtaskDueDates } from "@/features/activity-templates/lib/compute-due-dates";
import { getSubtaskList } from "@/features/activity-templates/lib/get-subtask-list";
import type {
  ActivityTemplates,
  ActivityType,
  GeneralActivity,
} from "@/features/activity-templates/lib/schema";
import useCreateTasksBulk from "@/hooks/mutations/task/use-create-tasks-bulk";
import { toast } from "@/lib/toast";

type ActivityModalProps = {
  open: boolean;
  onClose: () => void;
  templates: ActivityTemplates;
  activity: ActivityType | GeneralActivity;
  modality?: string;
  projectId: string;
};

function ActivityModal({
  open,
  onClose,
  templates,
  activity,
  modality,
  projectId,
}: ActivityModalProps) {
  const { t } = useTranslation();
  const { mutateAsync, isPending } = useCreateTasksBulk();

  const activityName = activity.name;
  const [operatorName, setOperatorName] = useState(activityName);
  const [publicationDate, setPublicationDate] = useState<Date | undefined>();

  const subtasks = getSubtaskList(activity, modality);

  const now = useMemo(() => new Date(), []);
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const { clampedSubtaskIds, dueDates } = useMemo(() => {
    if (!publicationDate)
      return { clampedSubtaskIds: [] as string[], dueDates: [] as Date[] };
    if (subtasks.length === 0) {
      // General activity: single task; clamp the single due date to today.
      const clamped =
        publicationDate.getTime() < today.getTime() ? today : publicationDate;
      return { clampedSubtaskIds: [] as string[], dueDates: [clamped] };
    }
    const result = computeSubtaskDueDates(subtasks, publicationDate, now);
    return {
      clampedSubtaskIds: result.clampedSubtaskIds,
      dueDates: result.dueDates,
    };
  }, [subtasks, publicationDate, now, today]);

  const isValid =
    operatorName.trim().length > 0 && publicationDate !== undefined;

  const handleSubmit = async () => {
    if (!isValid || !publicationDate) return;
    try {
      const expanded = expandActivity({
        templates,
        activity,
        modality,
        activityName,
        operatorName: operatorName.trim(),
        publicationDate,
        now,
      });
      await mutateAsync({ projectId, tasks: expanded.tasks });
      onClose();
      const total = expanded.tasks.length;
      const clampedCount = expanded.clampedSubtaskIds.length;
      if (clampedCount > 0) {
        toast.success(
          t("tasks:activityCreation.toast.createdCount", { count: total }),
          {
            description: t("tasks:activityCreation.toast.clampedWarning", {
              count: clampedCount,
            }),
          },
        );
      } else {
        toast.success(
          t("tasks:activityCreation.toast.createdCount", { count: total }),
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:activityCreation.toast.error"),
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>
            {t("tasks:activityCreation.modal.title", {
              name: activityName,
            })}
          </DialogTitle>
        </DialogHeader>
        <DialogPanel className="space-y-4 px-6 pb-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="activity-create-name"
              className="text-xs font-medium text-foreground"
            >
              {t("tasks:activityCreation.modal.nameLabel")}
            </label>
            <Input
              id="activity-create-name"
              autoFocus
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              placeholder={activityName}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="activity-create-date"
              className="text-xs font-medium text-foreground"
            >
              {t("tasks:activityCreation.modal.dateLabel")}
            </label>
            <div className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2">
              <CalendarIcon className="h-4 w-4 text-muted-foreground" />
              <input
                id="activity-create-date"
                type="date"
                className="flex-1 bg-transparent text-sm outline-none"
                value={
                  publicationDate
                    ? publicationDate.toISOString().slice(0, 10)
                    : ""
                }
                onChange={(e) =>
                  setPublicationDate(
                    e.target.value ? new Date(e.target.value) : undefined,
                  )
                }
              />
            </div>
          </div>

          {publicationDate && (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-foreground m-0">
                {t("tasks:activityCreation.modal.previewLabel")}
              </p>
              <ul className="max-h-56 overflow-y-auto rounded-md border border-border bg-muted/30 p-2 text-xs">
                {subtasks.length === 0 ? (
                  <li className="text-muted-foreground">
                    {activityName} - {operatorName.trim() || activityName}
                  </li>
                ) : (
                  subtasks.map((subtask, index) => {
                    const isClamped = clampedSubtaskIds.includes(subtask.id);
                    const date = dueDates[index];
                    return (
                      <li
                        key={subtask.id}
                        className={
                          isClamped
                            ? "flex items-center justify-between rounded px-2 py-1 text-foreground/60 line-through"
                            : "flex items-center justify-between rounded px-2 py-1"
                        }
                      >
                        <span>
                          {activityName} - {operatorName.trim() || activityName}
                          {" - "}
                          {subtask.name}
                        </span>
                        <span className="text-muted-foreground">
                          {date?.toISOString().slice(0, 10) ?? ""}
                        </span>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          )}
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>
            {t("common:actions.cancel")}
          </DialogClose>
          <Button onClick={handleSubmit} disabled={!isValid || isPending}>
            <PlusIcon className="h-3.5 w-3.5" />
            {t("tasks:activityCreation.modal.submit")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

export default ActivityModal;

// Suppress unused-import lint for Calendar (kept available for future use).
void Calendar;
