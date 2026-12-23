import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { Drawer } from "vaul";

import { useMediaQuery } from "@/shared/hooks/useMediaQuery";

/**
 * true: the modal is rendered in place (e.g. as a section inside Settings) instead of as a
 * dialog: no portal, overlay, focus trap or Esc handling, and no "Close" footer. Modals opened
 * from inside it are real dialogs again (the provider is reset for its children).
 */
export const EmbedModalContext = createContext(false);

type BaseModalProps = {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
  overlayClassName?: string;
  contentClassName?: string;
  hasUnsavedChanges?: boolean;
  showCloseButton?: boolean;
  maxWidth?: string;
  zIndex?: string;
  closeOnEsc?: boolean;
  closeOnOverlayClick?: boolean;
  showHeader?: boolean;
  fullWidthOnMd?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg' | string;
  maxHeight?: string;
  height?: string;
  backdropBlur?: boolean;
  /** On phones, render as a draggable bottom sheet (vaul). Set false to keep the centered modal. */
  mobileSheet?: boolean;
  /** Fixed action bar at the bottom (e.g. Cancel · Add task). It stays visible while the body
   *  scrolls. When omitted, no footer is shown. */
  footer?: ReactNode;
  /** No title bar / X anymore: true adds a footer with a single "Close" button (for modals that
   *  have no actions of their own). Ignored when `footer` is given. */
  closeFooter?: boolean;
  /** false: open without the entry animation (e.g. when one modal replaces another). */
  animate?: boolean;
};

// Constants
const DEFAULT_OVERLAY_CLASS = "bg-white/60 dark:bg-black/70";
const FOCUSABLE_SELECTOR = 'input, textarea, select, button, [tabindex="0"]';
const AUTOFOCUS_SELECTOR = '[autofocus], [data-autofocus="true"]';
const CONFIRM_MESSAGE = "You have unsaved changes. Are you sure you want to close?";

// Open desktop modals, oldest first: only the last one reacts to Escape.
const modalStack: symbol[] = [];

// Utility functions
const isTouch = () => "ontouchstart" in window || (navigator as any).maxTouchPoints > 0;

const isFocusable = (element: HTMLElement | null): element is HTMLElement => 
  element !== null && typeof element.focus === "function";

const findFocusableElement = (container: string, selector: string): HTMLElement | null =>
  document.querySelector(`${container} ${selector}`) as HTMLElement | null;

const BaseModal = ({
  isOpen,
  onClose,
  title,
  children,
  className = "",
  overlayClassName,
  contentClassName = "",
  hasUnsavedChanges = false,
  maxWidth = "max-w-md",
  zIndex = "z-10001",
  closeOnEsc = true,
  closeOnOverlayClick = true,
  fullWidthOnMd = false,
  padding = "md",
  maxHeight = "max-h-[90dvh]",
  height = "h-auto",
  backdropBlur = true,
  mobileSheet = true,
  animate = true,
  footer,
  closeFooter = false,
}: BaseModalProps) => {
  const { t } = useTranslation();
  const embedded = useContext(EmbedModalContext);
  const isPhone = useMediaQuery("(max-width: 639px)");
  const asSheet = mobileSheet && isPhone && !embedded;
  const lastActiveElement = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);

  // Keep refs updated without causing re-renders
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  // Stable close handler
  const handleClose = useCallback(() => {
    const shouldConfirm = hasUnsavedChangesRef.current;
    const shouldClose = !shouldConfirm || window.confirm(CONFIRM_MESSAGE);
    
    if (shouldClose) {
      onCloseRef.current();
    }
  }, []);

  // Focus management
  const manageFocus = useCallback(() => {
    if (!isOpen) return;

    // Store the previously focused element
    lastActiveElement.current = document.activeElement as HTMLElement | null;

    // Don't steal focus on touch devices
    if (isTouch()) return;

    setTimeout(() => {
      const modalContainer = '.BaseModal [role="dialog"]';
      const dialogElement = document.querySelector(modalContainer) as HTMLElement | null;
      const currentActive = document.activeElement as HTMLElement | null;

      // Don't change focus if an element inside modal is already focused (autofocus)
      if (dialogElement && currentActive && dialogElement.contains(currentActive)) {
        return;
      }

      // Find autofocus element first, then fallback to first focusable element
      const autoFocusElement = findFocusableElement('.BaseModal', AUTOFOCUS_SELECTOR);
      const firstFocusableElement = autoFocusElement || 
        findFocusableElement('.BaseModal', FOCUSABLE_SELECTOR);

      if (isFocusable(firstFocusableElement)) {
        firstFocusableElement.focus();
      }
    }, 0);
  }, [isOpen]);

  // Restore focus when modal closes
  const restoreFocus = useCallback(() => {
    const previousElement = lastActiveElement.current;
    if (isFocusable(previousElement)) {
      previousElement.focus();
    }
  }, []);

  // Keyboard event handler
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape" && closeOnEsc) {
      handleClose();
    }
  }, [closeOnEsc, handleClose]);

  // Overlay click handler
  const handleOverlayClick = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && closeOnOverlayClick) {
      handleClose();
    }
  }, [closeOnOverlayClick, handleClose]);

  // Modal lifecycle effects
  useEffect(() => {
    if (asSheet || !isOpen || embedded) return; // vaul handles focus, Escape and scroll lock

    const id = Symbol("modal");
    modalStack.push(id);
    const onKeyDown = (e: KeyboardEvent) => {
      // defaultPrevented: a modal above already used this key press
      if (e.defaultPrevented || modalStack[modalStack.length - 1] !== id) return;
      if (e.key === "Escape") e.preventDefault();
      handleKeyDown(e);
    };

    manageFocus();
    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("overflow-hidden");

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      modalStack.splice(modalStack.indexOf(id), 1);
      if (modalStack.length === 0) document.body.classList.remove("overflow-hidden");
      restoreFocus();
    };
  }, [asSheet, isOpen, embedded, handleKeyDown, manageFocus, restoreFocus]);

  // No title bar and no X: the title is only for screen readers. Actions (Cancel · Add…) go in
  // the fixed `footer`; modals without one close with Esc, a click outside or their own buttons.
  const footerContent = footer ?? (closeFooter ? (
    <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary)">
      {t("common.close", { defaultValue: "Close" })}
    </button>
  ) : null);
  const footerInner = footerContent ? (
    <div className="flex items-center justify-end gap-1">{footerContent}</div>
  ) : null;

  if (embedded) {
    if (!isOpen) return null;
    return (
      <EmbedModalContext.Provider value={false}>
        <div className={`flex h-full min-h-0 flex-col ${className}`.trim()} aria-label={title}>
          <div className={`min-h-0 flex-1 ${padding === "none" ? "flex flex-col overflow-y-auto" : "overflow-y-auto p-4 sm:p-6"} ${contentClassName}`.trim()}>
            {children}
          </div>
          {footer && (
            <footer className="shrink-0 border-t border-(--text-primary)/10 px-3 py-2">
              <div className="flex items-center justify-end gap-1">{footer}</div>
            </footer>
          )}
        </div>
      </EmbedModalContext.Provider>
    );
  }

  if (asSheet) {
    const sheetPadding = {
      none: '',
      sm: 'px-3 pb-3',
      md: 'px-4 pb-4',
      lg: 'px-5 pb-5',
    }[padding as string] ?? padding;

    return (
      <Drawer.Root
        open={isOpen}
        onOpenChange={(open) => { if (!open) handleClose(); }}
        dismissible={closeOnOverlayClick}
        repositionInputs={false}
      >
        <Drawer.Portal>
          <Drawer.Overlay
            className={`BaseModal fixed inset-0 ${zIndex} ${overlayClassName ?? DEFAULT_OVERLAY_CLASS} ${backdropBlur ? 'backdrop-blur-sm' : ''}`}
          />
          <Drawer.Content
            aria-describedby={undefined}
            onEscapeKeyDown={(e) => { if (!closeOnEsc) e.preventDefault(); }}
            className={`BaseModal fixed inset-x-0 bottom-0 ${zIndex} flex max-h-[92dvh] ${height !== "h-auto" ? height : ""} flex-col rounded-t-2xl border-t-ui border-(--border-primary) bg-(--bg-primary) shadow-xl outline-none pb-[env(safe-area-inset-bottom)] ${className}`}
          >
            <div aria-hidden className="mx-auto mt-2.5 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-(--border-primary)" />
            <Drawer.Title className="sr-only">{title || 'Dialog'}</Drawer.Title>
            <main className={`flex-initial min-h-0 overflow-y-auto overscroll-contain pt-2 ${sheetPadding} ${contentClassName}`.trim()}>
              {children}
            </main>
            {footerInner && (
              <footer className="sticky bottom-0 z-10 shrink-0 border-t border-(--text-primary)/10 bg-(--bg-primary) px-3 py-2">
                {footerInner}
              </footer>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  // Don't render if modal is closed
  if (!isOpen) return null;

  const paddingClass = {
    none: '',
    sm: 'p-3 sm:p-4',
    md: 'p-4 sm:p-5',
    lg: 'p-5 sm:p-6',
  }[padding as string] ?? padding;

  const overlayClasses = `
    BaseModal ${animate ? 'modal-animate' : ''} fixed inset-0 w-screen h-screen 
    ${overlayClassName ?? DEFAULT_OVERLAY_CLASS} 
    flex items-center justify-center ${zIndex} 
    ${backdropBlur ? 'backdrop-blur-md' : ''} w-full px-3 sm:px-4 overflow-hidden
  `.trim();

  const modalClasses = `
    bg-(--bg-primary) border-ui border-(--border-primary) 
    sm:border-ui rounded-lg sm:rounded-xl 
    ${paddingClass} w-full ${maxWidth} mx-auto ${className} 
    shadow-xl ${maxHeight} ${height}
    flex flex-col overflow-hidden
    ${fullWidthOnMd ? 'md:max-w-[85%]' : ''}
  `.trim();

  return createPortal(
    <div
      data-overlay="BaseModal-v2"
      className={overlayClasses}
      onClick={handleOverlayClick}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || undefined}
        className={modalClasses}
        onClick={(e) => e.stopPropagation()}
      >
        <main className={`${height !== "h-auto" ? 'flex-1' : 'flex-initial'} min-h-0 overflow-y-auto overscroll-contain ${contentClassName}`.trim()}>
          {children}
        </main>
        {footerInner && (
          <footer className={`sticky bottom-0 z-10 shrink-0 border-t border-(--text-primary)/10 bg-(--bg-primary) ${padding === 'none' ? 'px-3 py-2' : 'mt-3 pt-3'}`}>
            {footerInner}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
};

export default BaseModal;