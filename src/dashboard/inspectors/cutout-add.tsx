import { useState } from "react";
import { ellipseAxes } from "../../shared/geometry/circle.js";
import type { Cutout } from "../../shared/widget/cutouts.js";
import { Action } from "../studio/action.js";
import { Submenu } from "../studio/submenu.js";
import {
  IconBroadcast,
  IconCircle,
  IconFrame,
  IconPaste,
  IconPlus,
  IconScissors,
  IconTransform,
} from "../ui/icons.js";
import { MenuButton } from "../ui/popover.js";

export type CutoutShape = Omit<Cutout, "id" | "name" | "softness"> & { softness?: number };

export interface CutoutChoice {
  key: string;
  label: string;
  shape: CutoutShape;
}

interface AddCutoutSource {
  clipboard?: Cutout;
  shapes: () => CutoutChoice[];
  sources: () => CutoutChoice[];
  importShape: (shape: CutoutShape, name: string) => void;
  add: (shape: "rectangle" | "circle" | "custom") => void;
}

const shapes = [
  { shape: "rectangle", label: "Rectangle", Icon: IconFrame },
  { shape: "circle", label: "Circle", Icon: IconCircle },
  { shape: "custom", label: "Custom", Icon: IconScissors },
] as const;

export function cutoutIcon({ points, curves }: CutoutShape): typeof IconFrame {
  if (curves && ellipseAxes(points, curves)) return IconCircle;

  if (points.length === 4 && !Object.keys(curves ?? {}).length) {
    const [a, b, c, d] = points;
    if (!a || !b || !c || !d) return IconScissors;
    const midpointsMatch =
      Math.abs(a[0] + c[0] - b[0] - d[0]) < 1e-7 && Math.abs(a[1] + c[1] - b[1] - d[1]) < 1e-7;
    if (midpointsMatch) return IconFrame;
  }

  return IconScissors;
}

function Choices({
  choices,
  select,
}: {
  choices: CutoutChoice[];
  select: (choice: CutoutChoice) => void;
}) {
  return choices.map((choice) => {
    const Shape = cutoutIcon(choice.shape);
    return (
      <Action
        key={choice.key}
        title={choice.label}
        icon={<Shape size={15} />}
        onClick={() => select(choice)}
      >
        {choice.label}
      </Action>
    );
  });
}

function ImportMenu({
  list,
  close,
  active,
  setActive,
}: {
  list: AddCutoutSource;
  close: () => void;
  active?: string;
  setActive: React.Dispatch<React.SetStateAction<string | undefined>>;
}) {
  const { clipboard } = list;
  const groups = [
    { label: "From shape", Icon: IconTransform, choices: list.shapes() },
    { label: "From OBS source", Icon: IconBroadcast, choices: list.sources() },
  ];

  function select({ label, shape }: Omit<CutoutChoice, "key">) {
    close();
    list.importShape(shape, label);
  }

  return (
    <>
      {groups.map(
        ({ label, Icon, choices }) =>
          choices.length > 0 && (
            <Submenu
              key={label}
              label={label}
              icon={<Icon size={15} />}
              active={active === label}
              setActive={(open) =>
                setActive((prev) => (open ? label : prev === label ? undefined : prev))
              }
            >
              <Choices choices={choices} select={select} />
            </Submenu>
          ),
      )}
      {clipboard && (
        <Action
          icon={<IconPaste size={15} />}
          onClick={() => select({ shape: clipboard, label: clipboard.name })}
        >
          Paste cutout
        </Action>
      )}
    </>
  );
}

export function AddCutout({ list, full }: { list: AddCutoutSource; full: boolean }) {
  const [active, setActive] = useState<string>();
  const reset = () => setActive(undefined);
  return (
    <MenuButton
      onBack={active ? reset : undefined}
      onDismiss={reset}
      icon={<IconPlus size={15} />}
      label="Add cutout"
      screenKey="cutouts:add"
      disabled={full}
    >
      {(close) => (
        <>
          {shapes.map(({ shape, label, Icon }) => (
            <Action
              key={shape}
              icon={<Icon size={15} />}
              onClick={() => {
                close();
                list.add(shape);
              }}
            >
              {label}
            </Action>
          ))}
          <ImportMenu active={active} setActive={setActive} list={list} close={close} />
        </>
      )}
    </MenuButton>
  );
}
