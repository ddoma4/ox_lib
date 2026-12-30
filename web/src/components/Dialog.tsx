import { cn, Modal } from "@heroui/react";
import type { ReactNode } from "react";
import { useTheme } from "../stores/theme";

interface Props {
  isOpen: boolean;
  /** Called for Escape. Leave out to keep the dialog open. */
  onClose?: (() => void) | undefined;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | undefined;
  centered?: boolean | undefined;
  scrollInside?: boolean | undefined;
  className?: string;
  children: ReactNode;
}

/** A HeroUI modal that only closes through its buttons or Escape, never by clicking outside. */
export function Dialog({ isOpen, onClose, size = "md", centered = true, scrollInside = true, className, children }: Props) {
  const blurred = useTheme((s) => s.theme.blur > 0);
  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose?.(); }} isDismissable={false} isKeyboardDismissDisabled={!onClose} variant={blurred ? "blur" : "opaque"}>
      <Modal.Container placement={centered ? "center" : "top"} scroll={scrollInside ? "inside" : "outside"} size={size === "xl" ? "lg" : size}>
        <Modal.Dialog className={cn(size === "xl" && "sm:max-w-3xl", className)}>{children}</Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
