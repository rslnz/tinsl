import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useScreenNavigation } from "../state/navigation.js";
import { Button } from "./button.js";
import { type MenuSide, positionMenu } from "./floating.js";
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

type MenuRef = RefObject<HTMLDivElement | null>;
type TriggerRef = RefObject<HTMLButtonElement | null>;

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

  const [side, setSide] = useState<MenuSide>();
  useLayoutEffect(() => {
    const anchor = triggerRef.current;
    const menu = menuRef.current;
    if (!host || !floating || !anchor || !menu) return setSide(undefined);
    return positionMenu(anchor, menu, align, matchWidth, setSide, closeMenu);
  }, [host, floating, align, matchWidth, closeMenu]);

  const attached = side === "detached" ? undefined : side;
  useMenuFocus(focusMenu, sheet || !!side, menuRef);
  useOutsideDismiss(floating, [triggerRef, menuRef], () => closeMenu(false), {
    focusin: focusMenu,
    onEscape: () => handlePopoverEscape(menuRef.current, onBack, closeMenu),
  });

  const ready = open && (sheet || !!host);
  const content = useMemo(() => (ready ? children(closeMenu) : null), [ready, children, closeMenu]);
  const panel = ready && (
    <div
      ref={menuRef}
      data-popover-menu=""
      data-attached={attached}
      className={sheet ? styles.sheetMenu : styles.menu}
    >
      {content}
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
