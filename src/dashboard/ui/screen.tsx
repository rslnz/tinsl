import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { IconChevronLeft } from "./icons.js";
import s from "./modal.module.css";
import { restoreFocus } from "./use-outside-dismiss.js";

export const ScreenActive = createContext(true);

interface ScreenProps {
  trigger: RefObject<HTMLButtonElement | null>;
  title: string;
  close: () => void;
  actions?: ReactNode;
  children: ReactNode;
}

export function Screen({ trigger, title, close, actions, children }: ScreenProps) {
  const active = useContext(ScreenActive);
  const section = useRef<HTMLElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const dismiss = useEffectEvent(close);
  const host = trigger.current?.closest("dialog,main");

  useLayoutEffect(() => {
    if (!active) {
      dismiss();
      return;
    }

    if (!host) return;
    const button = trigger.current;
    back.current?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      if (!back.current?.getClientRects().length) return;
      if (document.querySelector("dialog[open]") && !(host instanceof HTMLDialogElement)) return;
      const screens = host?.querySelectorAll("[data-screen]");
      if (screens?.length && screens[screens.length - 1] !== section.current) return;

      event.preventDefault();
      dismiss();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      restoreFocus(button, host);
    };
  }, [active, host, trigger]);

  if (!active || !host) return null;

  return createPortal(
    <section
      ref={section}
      className={`${s.dialog} ${s.screen}`}
      data-sheet=""
      data-screen=""
      aria-label={title}
    >
      <header className={s.title}>
        <button
          type="button"
          ref={back}
          className={s.back}
          title="Back"
          aria-label="Back"
          onClick={close}
        >
          <IconChevronLeft size={16} />
          <span>{title}</span>
        </button>
        {actions}
      </header>
      <div className={s.content} data-view-scroll="screen">
        {children}
      </div>
    </section>,
    host,
  );
}
