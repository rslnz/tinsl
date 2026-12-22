import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useScreenNavigation } from "../state/navigation.js";
import { Button } from "./button.js";
import { ICON_SIZE, IconChevronDown } from "./icons.js";
import styles from "./popover.module.css";
import { Screen } from "./screen.js";
import { useSheet } from "./use-sheet.js";

export interface PopoverProps {
  trigger: ReactNode;
  wrapClassName?: string;
  triggerClassName?: string;
  triggerIcon?: boolean;
  triggerQuiet?: boolean;
  triggerChevron?: boolean;
  triggerLabel?: string;
  screenKey?: string;
  triggerTitle?: string | null;
  focusOptions?: boolean;
  disabled?: boolean;
  invalid?: boolean;

  onBack?: () => void;
  onDismiss?: () => void;
  align?: "left" | "right";
  matchWidth?: boolean;
  children: (close: () => void) => ReactNode;
}

const VIEWPORT_MARGIN = 8;

const MENU_GAP = 4;

type MenuRef = React.RefObject<HTMLDivElement | null>;

type TriggerRef = React.RefObject<HTMLButtonElement | null>;

function computeMenuStyle(
  rect: DOMRect,
  rawW: number,
  rawH: number,
  align: "left" | "right",
  matchWidth: boolean,
): CSSProperties {
  const menuW = matchWidth ? Math.max(rawW, rect.width) : rawW || 168;
  const menuH = rawH || 160;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const preferredLeft = align === "left" ? rect.left : rect.right - menuW;
  const left = Math.max(VIEWPORT_MARGIN, Math.min(vw - menuW - VIEWPORT_MARGIN, preferredLeft));
  const spaceBelow = vh - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
  const spaceAbove = rect.top - MENU_GAP - VIEWPORT_MARGIN;
  const openAbove = spaceBelow < menuH && spaceAbove > spaceBelow;
  const maxHeight = Math.min(
    vh - 2 * VIEWPORT_MARGIN,
    Math.max(120, openAbove ? spaceAbove : spaceBelow),
  );
  const clampedH = Math.min(menuH, maxHeight);
  const top = openAbove
    ? Math.max(VIEWPORT_MARGIN, rect.top - clampedH - MENU_GAP)
    : Math.max(VIEWPORT_MARGIN, Math.min(vh - clampedH - VIEWPORT_MARGIN, rect.bottom + MENU_GAP));

  return {
    top,
    left,
    maxHeight,
    minWidth: matchWidth ? rect.width : undefined,
    visibility: "visible",
  };
}

function useMenuPosition(
  open: boolean,
  align: "left" | "right",
  matchWidth: boolean,
  triggerRef: TriggerRef,
  menuRef: MenuRef,
  close: () => void,
) {
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({ visibility: "hidden" });

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const btn = triggerRef.current;
      const menu = menuRef.current;
      if (!btn || !menu) return;
      if (!btn.getClientRects().length) return close();

      setMenuStyle(
        computeMenuStyle(
          btn.getBoundingClientRect(),
          menu.offsetWidth,
          Math.max(menu.offsetHeight, menu.scrollHeight + 2),
          align,
          matchWidth,
        ),
      );
    };

    updatePosition();

    const resize = new ResizeObserver(updatePosition);

    if (menuRef.current) resize.observe(menuRef.current);
    if (triggerRef.current) resize.observe(triggerRef.current);

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      resize.disconnect();
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align, matchWidth, menuRef, triggerRef, close]);

  return menuStyle;
}

function useMenuDismissal(
  open: boolean,
  focusMenu: boolean,
  triggerRef: TriggerRef,
  menuRef: MenuRef,
  closeMenu: () => void,
  onBack?: () => void,
) {
  useEffect(() => {
    if (!open) return;

    const onDown = (e: Event) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;

      closeMenu();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || e.key !== "Escape") return;

      if (onBack) {
        e.preventDefault();
        e.stopPropagation();
        menuRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
        onBack();
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);

    if (focusMenu) window.addEventListener("focusin", onDown);

    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("focusin", onDown);
    };
  }, [open, focusMenu, onBack, closeMenu, triggerRef, menuRef]);
}

function panelTitle(label: string | undefined, trigger: ReactNode) {
  if (label) return label.split(": ")[0] ?? label;
  return typeof trigger === "string" ? trigger : "Options";
}

function useMenuHost(floating: boolean, triggerRef: TriggerRef) {
  const [host, setHost] = useState<Element | null>(null);

  useLayoutEffect(() => {
    setHost(floating ? (triggerRef.current?.closest("dialog") ?? document.body) : null);
  }, [floating, triggerRef]);

  return host;
}

export function Popover({
  trigger,
  wrapClassName,
  triggerClassName,
  triggerIcon,
  triggerQuiet,
  triggerChevron,
  triggerLabel,
  screenKey,
  triggerTitle = triggerLabel,
  focusOptions = false,
  disabled = false,
  invalid = false,
  onBack,
  onDismiss,
  align = "right",
  matchWidth = false,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (wasOpen.current && !open) onDismiss?.();

    wasOpen.current = open;
  }, [open, onDismiss]);

  const sheet = useSheet();
  const title = panelTitle(triggerLabel, trigger);
  const key = `menu:${screenKey ?? title}`;
  useScreenNavigation(key, sheet && open, () => {
    if (sheet && !disabled) setOpen(true);
  });
  const floating = open && !sheet;
  const focusMenu = focusOptions && open;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const host = useMenuHost(floating, triggerRef);

  const closeMenu = useCallback(() => {
    setOpen(false);

    const trigger = triggerRef.current;

    requestAnimationFrame(() => {
      if (document.activeElement === document.body) trigger?.focus({ preventScroll: true });
    });
  }, []);

  const menuStyle = useMenuPosition(!!host, align, matchWidth, triggerRef, menuRef, closeMenu);

  const menuVisible = sheet || menuStyle.visibility === "visible";

  useEffect(() => {
    if (!focusMenu || !menuVisible) return;

    const menu = menuRef.current;
    const selected = menu?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    const firstOption = menu?.querySelector<HTMLButtonElement>("button");
    (selected ?? firstOption)?.focus();
  }, [focusMenu, menuVisible]);

  useMenuDismissal(floating, focusMenu, triggerRef, menuRef, closeMenu, onBack);

  const panel = open && (
    <div
      ref={menuRef}
      data-popover-menu=""
      className={sheet ? styles.sheetMenu : styles.menu}
      style={sheet ? undefined : menuStyle}
    >
      {children(closeMenu)}
    </div>
  );

  return (
    <div className={`${styles.wrap} ${wrapClassName ?? ""}`}>
      <Button
        ref={triggerRef}
        iconOnly={triggerIcon}
        quiet={triggerQuiet}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={triggerClassName}
        title={triggerTitle ?? undefined}
        aria-label={triggerLabel}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();

          setOpen((value) => !value);
        }}
      >
        {trigger}
        {triggerChevron && <IconChevronDown className={styles.chevron} size={ICON_SIZE.xs} />}
      </Button>

      {open &&
        (sheet ? (
          <Screen trigger={triggerRef} title={title} close={closeMenu}>
            {panel}
          </Screen>
        ) : (
          host && createPortal(panel, host)
        ))}
    </div>
  );
}

export { styles as popoverStyles };
