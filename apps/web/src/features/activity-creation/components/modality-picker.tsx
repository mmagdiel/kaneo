import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";

type ModalityPickerProps = {
  open: boolean;
  modalityLabels: Array<{ id: string; label: string }>;
  onSelect: (modalityId: string) => void;
  onCancel: () => void;
};

function ModalityPicker({
  open,
  modalityLabels,
  onSelect,
  onCancel,
}: ModalityPickerProps) {
  const { t } = useTranslation();

  if (modalityLabels.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>
            {t("tasks:activityCreation.modalityPicker.title")}
          </DialogTitle>
        </DialogHeader>
        <DialogPanel className="px-6 pb-2">
          <p className="text-sm text-muted-foreground">
            {t("tasks:activityCreation.modalityPicker.description")}
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {modalityLabels.map((modality) => (
              <Button
                key={modality.id}
                variant="outline"
                className="justify-start"
                onClick={() => onSelect(modality.id)}
              >
                {modality.label}
              </Button>
            ))}
          </div>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>
            {t("common:actions.cancel")}
          </DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

export default ModalityPicker;
