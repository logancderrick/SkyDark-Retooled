import { ReactNode, useEffect, useId, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import CloseIcon from "./CloseIcon";

export type ModalVariant = "center" | "slideRight";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** "slideRight" = panel slides in from the right (Skydark-style). Default "center". */
  variant?: ModalVariant;
  /** Optional action (e.g. Edit icon) shown in the header next to the title. */
  rightAction?: ReactNode;
  /** Optional sticky bar rendered below the scrollable body (always visible). */
  footer?: ReactNode;
}

export default function Modal({ open, onClose, title, children, variant = "center", rightAction, footer }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const isSlideRight = variant === "slideRight";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/30 z-40"
            onClick={onClose}
            aria-hidden
          />
          <div
            className={
              isSlideRight
                ? "fixed inset-0 z-50 flex justify-end pointer-events-none"
                : "fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            }
          >
            <motion.div
              initial={isSlideRight ? { x: "100%" } : { opacity: 0, scale: 0.95 }}
              animate={isSlideRight ? { x: 0 } : { opacity: 1, scale: 1 }}
              exit={isSlideRight ? { x: "100%" } : { opacity: 0, scale: 0.95 }}
              transition={{ type: "tween", duration: 0.25, ease: "easeInOut" }}
              className={
                isSlideRight
                  ? "bg-skydark-surface w-full max-w-md sm:max-w-lg flex flex-col h-full overflow-hidden pointer-events-auto rounded-l-2xl shadow-skydark-modal"
                  : "bg-skydark-surface rounded-modal shadow-skydark-modal max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col pointer-events-auto"
              }
              ref={dialogRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
            >
              {isSlideRight ? (
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 p-4 border-b border-skydark-border shrink-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-2 -ml-2 rounded-lg hover:bg-skydark-surface-muted text-skydark-text-secondary"
                    aria-label="Close"
                  >
                    ←
                  </button>
                  <h2 id={titleId} className="text-lg font-semibold text-skydark-text text-center min-w-0">
                    {title}
                  </h2>
                  <div className="w-10 flex justify-end">{rightAction ?? null}</div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 p-4 border-b border-skydark-border shrink-0">
                  <h2 id={titleId} className="text-lg font-semibold text-skydark-text min-w-0">
                    {title}
                  </h2>
                  <div className="flex items-center gap-1 shrink-0">
                    {rightAction ?? null}
                    <button
                      type="button"
                      onClick={onClose}
                      className="p-2 -mr-2 rounded-lg hover:bg-skydark-surface-muted text-skydark-text-secondary"
                      aria-label="Close"
                    >
                      <CloseIcon className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}
              <div className="p-4 overflow-auto flex-1">{children}</div>
              {footer && <div className="p-4 border-t border-skydark-border shrink-0">{footer}</div>}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
