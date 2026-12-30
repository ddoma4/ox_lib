import { cn } from "@heroui/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { animationMs } from "../stores/theme";

interface Props {
  visible: boolean;
  onExited?: () => void;
  className?: string;
  children: ReactNode;
}

/** Fades and scales its children in and out, and removes them once hidden. */
export function Presence({ visible, onExited, className, children }: Props) {
  const [mounted, setMounted] = useState(visible);
  const exited = useRef(onExited);
  useEffect(() => { exited.current = onExited; });
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible || !mounted) return;
    const t = setTimeout(() => { setMounted(false); exited.current?.(); }, animationMs());
    return () => clearTimeout(t);
  }, [visible, mounted]);

  if (!mounted) return null;
  return <div data-state={visible ? "open" : "closed"} className={cn("ox-presence", className)}>{children}</div>;
}
