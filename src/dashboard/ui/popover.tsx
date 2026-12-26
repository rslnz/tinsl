import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useScreenNavigation } from "../state/navigation.js";
import { Button } from "./button.js";
import { ICON_SIZE, IconChevronDown, IconMore } from "./icons.js";
import styles from "./popover.module.css";
import { Screen } from "./screen.js";
import { restoreFocus, useOutsideDismiss } from "./use-outside-dismiss.js";
import { useSheet } from "./use-sheet.js";

interface PopoverTriggerProps {
  ref: RefObject<HTMLButtonElement | null>;
  "aria-expanded": boolean;
  "data-attached"?: "top" | "bottom";
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}

export interface PopoverProps {
  trigger: (props: PopoverTriggerProps) => ReactNode;
  title: string;
  className?: string;
  align?: "left" | "right";
  matchWidth?: boolean;
  focusOptions?: boolean;
  disabled?: boolean;
  screenKey?: string;
  onBack?: () => void;
  onDismiss?: () => void;
  children: (close: () => void) => ReactNode;
}

interface MenuButtonProps
  extends Omit<PopoverProps, "trigger" | "title" | "className" | "matchWidth"> {
  label: string;
  title?: string;
  icon?: ReactNode;
}

const VIEWPORT_MARGIN = 8;

const MENU_GAP = 4;

type MenuRef = React.RefObject<HTMLDivElement | null>;

type TriggerRef = React.RefObject<HTMLButtonElement | null>;

interface MenuPos {
  visible: boolean;
  top?: number;
  left?: number;
  maxHeight?: number;
  maxWidth?: number;
  minWidth?: number;
  side: "top" | "bottom";
  flush: boolean;
}

const HIDDEN_POS: MenuPos = { visible: false, side: "bottom", flush: false };

function computeMenuPos(
  rect: DOMRect,
  rawW: number,
  rawH: number,
  align: "left" | "right",
  matchWidth: boolean,
): MenuPos {
  const menuW = matchWidth ? Math.max(rawW, rect.width) : rawW || 168;
  const menuH = rawH || 160;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const flush = matchWidth && menuW <= rect.width + 1;
  const gap = flush ? -1 : MENU_GAP;

  const preferredLeft = align === "left" ? rect.left : rect.right - menuW;
  const left = Math.max(VIEWPORT_MARGIN, Math.min(vw - menuW - VIEWPORT_MARGIN, preferredLeft));
  const spaceBelow = vh - rect.bottom - gap - VIEWPORT_MARGIN;
  const spaceAbove = rect.top - gap - VIEWPORT_MARGIN;
  const openAbove = spaceBelow < menuH && spaceAbove > spaceBelow;
  const maxHeight = Math.min(
    vh - 2 * VIEWPORT_MARGIN,
    Math.max(120, openAbove ? spaceAbove : spaceBelow),
  );
  const clampedH = Math.min(menuH, maxHeight);
  const top = openAbove
    ? Math.max(VIEWPORT_MARGIN, rect.top - clampedH - gap)
    : Math.max(VIEWPORT_MARGIN, Math.min(vh - clampedH - VIEWPORT_MARGIN, rect.bottom + gap));

  return {
    visible: true,
    side: openAbove ? "top" : "bottom",
    flush,
    top,
    left,
    maxHeight,
    maxWidth: vw - 2 * VIEWPORT_MARGIN,
    minWidth: matchWidth ? rect.width : undefined,
  };
}

function samePos(a: MenuPos, b: MenuPos) {
  return (
    a.visible === b.visible &&
    a.side === b.side &&
    a.flush === b.flush &&
    a.top === b.top &&
    a.left === b.left &&
    a.maxHeight === b.maxHeight &&
    a.maxWidth === b.maxWidth &&
    a.minWidth === b.minWidth
  );
}

function toMenuStyle(pos: MenuPos): CSSProperties {
  if (!pos.visible) return { visibility: "hidden" };
  return {
    top: pos.top,
    left: pos.left,
    maxHeight: pos.maxHeight,
    maxWidth: pos.maxWidth,
    minWidth: pos.minWidth,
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
  const [pos, setPos] = useState(HIDDEN_POS);

  useLayoutEffect(() => {
    if (!open) {
      setPos(HIDDEN_POS);
      return;
    }

    let raf = 0;

    const updatePosition = () => {
      const btn = triggerRef.current;
      const menu = menuRef.current;
      if (!btn || !menu) return;
      if (!btn.getClientRects().length) return close();

      const next = computeMenuPos(
        btn.getBoundingClientRect(),
        menu.offsetWidth,
        Math.max(menu.offsetHeight, menu.scrollHeight + 2),
        align,
        matchWidth,
      );
      setPos((prev) => (samePos(prev, next) ? prev : next));
    };

    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          updatePosition();
        });
      }
    };

    updatePosition();

    const resize = new ResizeObserver(updatePosition);
    if (menuRef.current) resize.observe(menuRef.current);
    if (triggerRef.current) resize.observe(triggerRef.current);

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      resize.disconnect();
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, align, matchWidth, menuRef, triggerRef, close]);

  return open ? pos : HIDDEN_POS;
}

function useMenuHost(floating: boolean, triggerRef: TriggerRef) {
  const [host, setHost] = useState<Element | null>(null);

  useLayoutEffect(() => {
    setHost(floating ? (triggerRef.current?.closest("dialog") ?? document.body) : null);
  }, [floating, triggerRef]);

  return host;
}

function useMenuFocus(focusMenu: boolean, menuVisible: boolean, menuRef: MenuRef) {
  useEffect(() => {
    if (!focusMenu || !menuVisible) return;

    const menu = menuRef.current;
    const selected = menu?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    const firstOption = menu?.querySelector<HTMLButtonElement>("button");
    (selected ?? firstOption)?.focus({ preventScroll: true });
  }, [focusMenu, menuVisible, menuRef]);
}

function useDismissCallback(open: boolean, onDismiss?: () => void) {
  const wasOpen = useRef(false);
  const notifyDismiss = useEffectEvent(() => onDismiss?.());

  useEffect(() => {
    if (wasOpen.current && !open) notifyDismiss();
    wasOpen.current = open;
  }, [open]);

  useEffect(
    () => () => {
      if (wasOpen.current) {
        wasOpen.current = false;
        notifyDismiss();
      }
    },
    [],
  );
}

function usePopoverOpen(
  disabled: boolean,
  sheet: boolean,
  screenId: string,
  onDismiss?: () => void,
) {
  const [open, setOpen] = useState(false);
  useDismissCallback(open, onDismiss);
  useScreenNavigation(screenId, sheet && open, () => {
    if (sheet && !disabled) setOpen(true);
  });

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  return [open, setOpen] as const;
}

function handlePopoverEscape(
  menu: HTMLDivElement | null,
  onBack: (() => void) | undefined,
  closeMenu: () => void,
) {
  if (!onBack) return closeMenu();
  menu?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
  onBack();
}

export function Popover({
  trigger,
  title,
  className = "",
  align = "right",
  matchWidth = false,
  focusOptions = false,
  disabled = false,
  screenKey,
  onBack,
  onDismiss,
  children,
}: PopoverProps) {
  const sheet = useSheet();
  const [open, setOpen] = usePopoverOpen(disabled, sheet, `menu:${screenKey ?? title}`, onDismiss);
  const floating = open && !sheet;
  const focusMenu = focusOptions && open;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const host = useMenuHost(floating, triggerRef);

  const closeMenu = useCallback(
    (returnFocus = true) => {
      setOpen(false);
      if (returnFocus) restoreFocus(triggerRef.current, host);
    },
    [host, setOpen],
  );

  const pos = useMenuPosition(!!host, align, matchWidth, triggerRef, menuRef, closeMenu);
  const attached = pos.flush && pos.visible ? pos.side : undefined;

  useMenuFocus(focusMenu, sheet || pos.visible, menuRef);
  useOutsideDismiss(floating, [triggerRef, menuRef], () => closeMenu(false), {
    focusin: focusMenu,
    onEscape: () => handlePopoverEscape(menuRef.current, onBack, closeMenu),
  });

  const panel = open && (
    <div
      ref={menuRef}
      data-popover-menu=""
      data-attached={attached}
      className={sheet ? styles.sheetMenu : styles.menu}
      style={sheet ? undefined : toMenuStyle(pos)}
    >
      {children(closeMenu)}
    </div>
  );

  const overlay =
    open &&
    (sheet ? (
      <Screen trigger={triggerRef} title={title} close={closeMenu}>
        {panel}
      </Screen>
    ) : (
      host && createPortal(panel, host)
    ));

  return (
    <div className={`${styles.wrap} ${className}`}>
      {trigger({
        ref: triggerRef,
        "aria-expanded": open,
        "data-attached": attached,
        onClick: (e) => {
          e.stopPropagation();
          setOpen((value) => !value);
        },
      })}
      {overlay}
    </div>
  );
}

export function PopoverChevron() {
  return <IconChevronDown className={styles.chevron} size={ICON_SIZE.xs} />;
}

export function MenuButton({
  label,
  title = label,
  icon = <IconMore size={15} />,
  align = "right",
  focusOptions = true,
  disabled = false,
  screenKey,
  onBack,
  onDismiss,
  children,
}: MenuButtonProps) {
  return (
    <Popover
      title={label}
      align={align}
      focusOptions={focusOptions}
      disabled={disabled}
      screenKey={screenKey}
      onBack={onBack}
      onDismiss={onDismiss}
      trigger={(trigger) => (
        <Button {...trigger} iconOnly quiet disabled={disabled} aria-label={label} title={title}>
          {icon}
        </Button>
      )}
    >
      {children}
    </Popover>
  );
}

export { styles as popoverStyles };
