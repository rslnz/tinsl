import { useEffect, useState } from "react";
import type { Project } from "../../../shared/scene/scene.js";
import type { WidgetLayout } from "../../../shared/widget/layout.js";
import { Button } from "../../ui/button.js";
import { FieldRow } from "../../ui/field-row.js";
import { IconWarning } from "../../ui/icons.js";
import { SegmentedControl } from "../../ui/segmented-control.js";
import { willContainAdjust } from "../studio-commands.js";
import { CanvasSize, SizePresetMenu } from "./canvas-size.js";
import s from "./widget-settings.module.css";

type EdgeMode = "expand" | "clip" | "inside";
type PendingReason = "inside" | "resize" | "fixed";

interface PendingChange {
  reason: PendingReason;
  next: WidgetLayout;
  layout: WidgetLayout;
  project: Project;
}

function edgeMode(layout: WidgetLayout): EdgeMode {
  if (layout.contain) return "inside";
  return layout.crop ? "clip" : "expand";
}

function pendingCopy(reason: PendingReason, next: WidgetLayout) {
  const dims = `${next.size.width} × ${next.size.height}`;
  if (reason === "inside") {
    return {
      text: "May move or resize shapes and break the layout.",
      confirm: "Keep inside",
    };
  }

  if (reason === "fixed") {
    return {
      text: `${dims} uses Inside and may break the layout.`,
      confirm: "Inside",
    };
  }

  return {
    text: `Fits shapes into ${dims} and may break the layout.`,
    confirm: "Resize",
  };
}

function ContainConfirm({
  pending,
  edgesHidden,
  cancel,
  apply,
}: {
  pending: PendingChange;
  edgesHidden: boolean;
  cancel: () => void;
  apply: (next: WidgetLayout) => void;
}) {
  const { text, confirm } = pendingCopy(pending.reason, pending.next);

  return (
    <div className={s.confirmBox} role="alert">
      <div className={s.confirmText}>
        <IconWarning size={14} className={s.confirmIcon} />
        <span>{text}</span>
      </div>
      <div className={s.confirmActions}>
        <Button quiet onClick={cancel}>
          Cancel
        </Button>
        {edgesHidden && (
          <Button onClick={() => apply({ ...pending.next, contain: false, crop: true })}>
            Use Clip
          </Button>
        )}
        <Button className={s.confirmPrimary} onClick={() => apply(pending.next)}>
          {confirm}
        </Button>
      </div>
    </div>
  );
}

interface LayoutProps {
  layout: WidgetLayout;
  project: Project;
  configure: (next: WidgetLayout) => void;
}

function usePendingLayout({ layout, project, configure }: LayoutProps) {
  const [pending, setPending] = useState<PendingChange | null>(null);
  const activePending =
    pending && pending.layout === layout && pending.project === project ? pending : null;
  const draft = activePending?.reason === "resize" ? activePending.next : layout;

  useEffect(() => {
    if (!activePending) {
      if (pending) setPending(null);
      return;
    }

    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      if (document.querySelector("dialog[open], [data-popover-menu]")) return;
      event.preventDefault();
      setPending(null);
    }

    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [activePending, pending]);

  function request(reason: PendingReason, next: WidgetLayout) {
    if (willContainAdjust(project, layout, next)) {
      setPending({ reason, next, layout, project });
      return;
    }

    apply(next);
  }

  function apply(next: WidgetLayout) {
    setPending(null);
    configure(next);
  }

  function resize(next: WidgetLayout) {
    if (layout.size.width === next.size.width && layout.size.height === next.size.height) {
      setPending(null);
      return;
    }

    request("resize", next);
  }

  return { activePending, draft, request, resize, apply, cancel: () => setPending(null) };
}

export function WidgetLayoutFields(props: LayoutProps) {
  const { layout } = props;
  const { activePending, draft, request, resize, apply, cancel } = usePendingLayout(props);
  const edgesHidden = Boolean(layout.auto || layout.shape === "line");

  return (
    <>
      <FieldRow label="Mode">
        <SegmentedControl
          label="Canvas mode"
          value={layout.auto ? "auto" : "fixed"}
          options={[
            { value: "auto", label: "Auto" },
            { value: "fixed", label: "Fixed" },
          ]}
          onChange={(mode) => request("fixed", { ...layout, auto: mode === "auto" })}
        />
      </FieldRow>

      {!layout.auto && (
        <>
          <FieldRow label={<SizePresetMenu layout={draft} change={resize} />}>
            <CanvasSize layout={draft} change={resize} />
          </FieldRow>
          {layout.shape !== "line" && (
            <FieldRow label="Edges">
              <SegmentedControl
                label="Canvas edge behavior"
                value={edgeMode(layout)}
                options={[
                  { value: "expand", label: "Expand" },
                  { value: "clip", label: "Clip" },
                  { value: "inside", label: "Inside" },
                ]}
                onChange={(mode) =>
                  request("inside", {
                    ...layout,
                    contain: mode === "inside",
                    crop: mode !== "expand",
                  })
                }
              />
            </FieldRow>
          )}
        </>
      )}

      {activePending && (
        <ContainConfirm
          pending={activePending}
          edgesHidden={edgesHidden}
          cancel={cancel}
          apply={apply}
        />
      )}
    </>
  );
}
