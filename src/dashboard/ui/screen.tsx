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

      event.preventDefault();
      dismiss();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || document.activeElement === host)
          button?.focus({ preventScroll: true });
      });
    };
  }, [active, host, trigger]);

  if (!active || !host) return null;

  return createPortal(
    <section className={`${s.dialog} ${s.screen}`} data-sheet="" data-screen="" aria-label={title}>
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
