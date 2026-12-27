import { copyShape } from "../../../shared/geometry/decoration-shape.js";
import {
  blank,
  closedPath,
  decorationName,
  type Placement,
  requiresClosedShape,
  supportsZones,
} from "../../../shared/scene/scene.js";
import { segmentEffect } from "../../../shared/zones/dividers.js";
import {
  IconDuplicate,
  IconEdit,
  IconLink,
  IconPalette,
  IconPaste,
  IconTransform,
} from "../../ui/icons.js";
import { Action } from "../action.js";
import type { Session } from "../session.js";
import { Submenu } from "../submenu.js";
import type { Studio } from "../use-studio.js";
import { pasteZones } from "../widget-copy.js";

export type DecorationSession = Pick<Session, "scenes" | "sidebar" | "notify">;

interface DecorationActionsProps {
  studio: Pick<
    Studio,
    | "item"
    | "items"
    | "project"
    | "styles"
    | "selection"
    | "select"
    | "patch"
    | "change"
    | "applyStyle"
    | "duplicate"
    | "open"
    | "focus"
  >;
  session: DecorationSession;
}

interface Props extends DecorationActionsProps {
  item: Placement;
  close: () => void;
  onRename?: () => void;
  shapeOpen: boolean;
  showShape: (open: boolean) => void;
}

function CopySection({
  studio,
  session,
  item,
  close,
}: DecorationActionsProps & { item: Placement; close: () => void }) {
  const selection = studio.selection;
  const style = studio.styles[item.style];
  if (
    !style?.dividers ||
    selection?.trackId !== item.id ||
    selection.edit !== "zones" ||
    selection.zones.length !== 1
  )
    return null;
  const index = selection.zones[0];
  if (index === undefined) return null;
  return (
    <Action
      icon={<IconPalette />}
      onClick={() => {
        const effect = {
          ...segmentEffect(style.effect, style.effect.segmentOverrides?.[index]),
          segmentOverrides: undefined,
          visible: style.effect.visible,
        };
        session.sidebar.copyStyle(structuredClone({ ...style, effect }));
        close();
        session.notify("Segment style copied");
      }}
    >
      Copy segment style
    </Action>
  );
}

function CopyShapeSubmenu({
  studio,
  item,
  others,
  shapeOpen,
  showShape,
  run,
}: {
  studio: Pick<Studio, "item" | "select" | "patch" | "project">;
  item: Placement;
  others: Placement[];
  shapeOpen: boolean;
  showShape: (open: boolean) => void;
  run: (action: () => void) => void;
}) {
  if (!others.length) return null;
  return (
    <Submenu
      label="Copy shape from"
      icon={<IconTransform />}
      active={shapeOpen}
      setActive={showShape}
    >
      {others.map((other) => (
        <Action
          key={other.id}
          aria-pressed={false}
          icon={<IconTransform />}
          onClick={() =>
            run(() => {
              if (studio.item?.id === item.id) studio.select(null);
              studio.patch(item, { ...copyShape(other), contour: item.contour ?? item.id });
            })
          }
        >
          {decorationName(other, studio.project)}
        </Action>
      ))}
    </Submenu>
  );
}

export function DecorationActions({
  studio,
  session,
  item,
  close,
  onRename,
  shapeOpen,
  showShape,
}: Props) {
  const { clipboard, copyStyle } = session.sidebar;
  const style = studio.styles[item.style];
  if (!style) return null;

  const selected =
    studio.selection?.edit === "zones" && studio.selection.trackId === item.id
      ? studio.selection.zones
      : [];

  const widget = item.scene === blank;
  const linked = studio.project.items.some((p) => p.id !== item.id && p.style === item.style);
  const closedOnly = requiresClosedShape(item, studio.project);

  const others = widget
    ? studio.items.filter(
        (other) =>
          other.id !== item.id &&
          other.contour &&
          other.contour !== item.contour &&
          (!closedOnly || closedPath(other)),
      )
    : [];

  const shared =
    item.contour &&
    studio.items.some((other) => other.id !== item.id && other.contour === item.contour);

  function run(action: () => void) {
    close();
    action();
  }

  return (
    <>
      {onRename && (
        <Action icon={<IconEdit />} onClick={() => run(onRename)}>
          Rename
        </Action>
      )}
      {shared && (
        <Action
          icon={<IconLink />}
          onClick={() => run(() => studio.patch(item, { contour: crypto.randomUUID() }))}
        >
          Unlink shape
        </Action>
      )}
      <Action icon={<IconDuplicate />} onClick={() => run(() => studio.duplicate(item))}>
        Duplicate
      </Action>
      {!widget && session.scenes.length > 1 && (
        <Action
          icon={<IconDuplicate />}
          onClick={() =>
            run(() => {
              studio.focus(item.id);
              studio.open("transfer");
            })
          }
        >
          Copy to scenes…
        </Action>
      )}
      <Action
        icon={<IconPalette />}
        onClick={() =>
          run(() => {
            copyStyle(
              structuredClone({
                ...style,
                effect: { ...style.effect, segmentOverrides: undefined },
              }),
            );
            session.notify("Style copied");
          })
        }
      >
        Copy style
      </Action>
      <CopySection studio={studio} session={session} item={item} close={close} />
      {clipboard && (
        <Action
          icon={<IconPaste />}
          disabled={clipboard.kind !== style.kind}
          title={clipboard.kind !== style.kind ? "Choose the same decoration type" : undefined}
          onClick={() => run(() => studio.applyStyle(item, clipboard))}
        >
          Paste style
        </Action>
      )}
      {supportsZones(style) && clipboard?.kind === style.kind && selected.length > 0 && (
        <Action
          icon={<IconPaste />}
          onClick={() =>
            run(() => {
              studio.change(pasteZones(style, clipboard, selected));
            })
          }
        >
          Paste to selected zones
        </Action>
      )}
      {linked && (
        <Action icon={<IconLink />} onClick={() => run(() => studio.applyStyle(item, style))}>
          Unlink style
        </Action>
      )}
      <CopyShapeSubmenu
        studio={studio}
        item={item}
        others={others}
        shapeOpen={shapeOpen}
        showShape={showShape}
        run={run}
      />
    </>
  );
}
