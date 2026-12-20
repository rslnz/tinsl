import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { useScreenNavigation } from "../state/navigation.js";
import { IconChevronLeft, IconChevronRight } from "../ui/icons.js";
import { Screen } from "../ui/screen.js";
import { useSheet } from "../ui/use-sheet.js";
import { Action } from "./action.js";
import s from "./submenu.module.css";

interface Props {
  label: string;
  icon: ReactNode;
  children: ReactNode;
  active: boolean;
  setActive: (open: boolean) => void;
}

function useSubmenuPosition(active: boolean) {
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLFieldSetElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => () => window.clearTimeout(timer.current), []);

  const focus = useRef(false);
  const [back, setBack] = useState(false);

  useLayoutEffect(() => {
    window.clearTimeout(timer.current);

    if (!active) return;

    function position() {
      const parent = trigger.current,
        child = list.current;

      if (!parent || !child) return;

      const r = parent.getBoundingClientRect(),
        margin = 8;
      const width = child.offsetWidth;
      const right = r.right + 4 + width <= window.innerWidth - margin;
      const left = r.left - 4 - width >= margin;
      const narrow = !right && !left;
      setBack(narrow);

      const x = right
        ? r.right + 4
        : left
          ? r.left - 4 - width
          : Math.min(r.left, window.innerWidth - margin - width);
      const y = Math.min(r.top - 4, window.innerHeight - margin - child.offsetHeight);
      child.style.left = `${Math.max(margin, x)}px`;
      child.style.top = `${Math.max(margin, y)}px`;
    }

    position();

    if (focus.current)
      list.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();

    const resize = new ResizeObserver(position);

    if (list.current) resize.observe(list.current);

    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);

    return () => {
      resize.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [active]);

  return { trigger, list, timer, focus, back };
}

export function Submenu({ label, icon, children, active, setActive }: Props) {
  const id = useId();
  const sheet = useSheet();
  useScreenNavigation(`submenu:${label}`, active && sheet, () => {
    if (sheet) setActive(true);
  });

  const { trigger, list, timer, focus, back } = useSubmenuPosition(active && !sheet);

  function open(keyboard: boolean) {
    window.clearTimeout(timer.current);
    focus.current = keyboard;
    setActive(true);

    if (active && keyboard)
      list.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }

  function close() {
    setActive(false);
    trigger.current?.focus();
  }

  return (
    <div
      className={s.branch}
      onPointerEnter={() => window.clearTimeout(timer.current)}
      onPointerLeave={(e) => {
        window.clearTimeout(timer.current);

        if (!sheet && active && e.pointerType === "mouse" && !back)
          timer.current = window.setTimeout(() => setActive(false), 240);
      }}
    >
      <Action
        icon={icon}
        ref={trigger}
        aria-expanded={active}
        aria-controls={active ? id : undefined}
        onPointerEnter={(e) => {
          if (!sheet && e.pointerType === "mouse" && window.innerWidth > 520 && !active)
            timer.current = window.setTimeout(() => open(false), 135);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            open(true);
          }
        }}
        onClick={(e) => {
          if (active && e.detail && back) close();
          else open(true);
        }}
        end={<IconChevronRight size={14} />}
      >
        {label}
      </Action>

      {active && sheet && (
        <Screen trigger={trigger} title={label} close={close}>
          <div id={id}>{children}</div>
        </Screen>
      )}
      {active && !sheet && (
        <fieldset
          aria-label={label}
          id={id}
          ref={list}
          className={s.list}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              close();
            }

            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;

            e.preventDefault();
            const rows = Array.from(
              e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
            );

            const i =
              document.activeElement instanceof HTMLButtonElement
                ? rows.indexOf(document.activeElement)
                : -1;

            rows[(i + rows.length + (e.key === "ArrowDown" ? 1 : -1)) % rows.length]?.focus();
          }}
        >
          {back && (
            <Action icon={<IconChevronLeft size={14} />} onClick={close}>
              {label}
            </Action>
          )}
          {children}
        </fieldset>
      )}
    </div>
  );
}
