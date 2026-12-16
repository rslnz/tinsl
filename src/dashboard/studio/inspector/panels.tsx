import { type ReactNode, useState } from "react";
import type { Point2D } from "../../../shared/index.js";
import {
  blank,
  defaultTarget,
  type Edge,
  isWeather,
  type Placement,
  type Style,
  screen,
  sourceName,
} from "../../../shared/scene/scene.js";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { ChoiceSelect } from "../../ui/choice-select.js";
import {
  IconBulb,
  IconDuplicate,
  IconIcicle,
  IconSnowCap,
  IconSparkles,
  IconTinsel,
} from "../../ui/icons.js";
import { Actions } from "../../ui/modal.js";
import { Select } from "../../ui/select.js";
import { SceneView } from "../canvas/sources.js";
import { useScenes } from "../scene-context.js";
import { moveTo } from "../sidebar/placement.js";
import { InsetFields } from "./inset-fields.js";
import s from "./panels.module.css";
import { TransformInput } from "./transform-input.js";

export const icons = {
  lights: IconBulb,
  tinsel: IconTinsel,
  cap: IconSnowCap,
  icicles: IconIcicle,
  snow: IconSparkles,
};

function AreaFields({
  item,
  patch,
}: {
  item: Placement;
  patch: (p: Partial<Placement>, record?: boolean) => void;
}) {
  const box = item.target.box;

  function change(index: number, v: number, record: boolean) {
    const next: [number, number, number, number] = [...box];
    next[index] = v;

    const pts = item.points?.map(
      ([x, y]): Point2D => [
        next[0] + ((x - box[0]) * next[2]) / (box[2] || 1),
        next[1] + ((y - box[1]) * next[3]) / (box[3] || 1),
      ],
    );

    patch({ target: { ...item.target, box: next }, points: pts }, record);
  }

  return (
    <div className={s.grid}>
      {["X", "Y", "Width", "Height"].map((label, i) => (
        <TransformInput
          key={label}
          label={label}
          value={box[i] ?? 0}
          min={0}
          max={i % 2 === 0 ? 1280 : 720}
          update={(v, record) => change(i, v, record)}
        />
      ))}
    </div>
  );
}

interface Props {
  children?: ReactNode;
  line: boolean;
  item: Placement;
  style: Style;
  patch: (p: Partial<Placement>, record?: boolean) => void;
}

export function PlacementPanel({ children, line, item, style, patch }: Props) {
  const custom = ["area", "path"].includes(item.target.id);

  const edges: Edge[] =
    style.kind === "lights" || style.kind === "tinsel"
      ? ["Around", "Top", "Bottom", "Left", "Right"]
      : ["Top", "Bottom"];

  if (line) return null;
  if (custom && item.points)
    return (
      <AccordionCard title="Transform" defaultOpen={false}>
        <AreaFields item={item} patch={patch} />
      </AccordionCard>
    );

  return (
    <AccordionCard title="Placement" defaultOpen summary={!item.points ? item.edge : undefined}>
      {custom && <AreaFields item={item} patch={patch} />}
      {!item.points && !isWeather(style.kind) && (
        <>
          <ChoiceSelect<"rect" | "round">
            label="Frame"
            value={item.target.shape === "round" ? "round" : "rect"}
            options={[
              { label: "Rectangle", value: "rect" },
              { label: "Round", value: "round" },
            ]}
            onChange={(shape) =>
              patch({
                target: { ...item.target, shape: shape === "round" ? "round" : undefined },
              })
            }
          />
          <ChoiceSelect<Edge>
            label="Edge"
            value={item.edge}
            options={edges.map((value) => ({ label: value, value }))}
            onChange={(edge) => patch({ edge })}
          />
        </>
      )}
      {!item.points && <InsetFields item={item} patch={patch} />}
      {children}
    </AccordionCard>
  );
}

export function Transfer({
  close,
  item,
  style,
  done,
}: {
  item: Placement;
  style: Style;
  close: () => void;
  done: (a: Placement[], linked: boolean) => void;
}) {
  const { scenes } = useScenes();

  const [targets, set] = useState<Record<number, string>>({});

  const [linked, link] = useState(true);
  const [choices, remember] = useState<Record<number, string>>({});

  const free = ["area", "path"].includes(item.target.id);

  function transfer() {
    const result = Object.entries(targets).map(([key, id]) => {
      const scene = Number(key);
      const sources = scenes[scene]?.sources ?? [];

      const p =
        id === "original"
          ? {
              ...item,
              scene,
              target: { ...item.target, uid: crypto.randomUUID() },
              level: (sources[0]?.z ?? 0) + 1,
            }
          : moveTo(item, style, scene, sources.find((src) => src.id === id) ?? screen, sources);

      return { ...p, id: crypto.randomUUID(), hidden: false };
    });

    done(result, linked);
  }

  return (
    <>
      {scenes.map((scene, i) => {
        if (i === item.scene || i === blank) return null;

        const auto = defaultTarget(item, scene.sources);

        return (
          <div className={s.destination} key={scene.name}>
            <label>
              <input
                type="checkbox"
                checked={i in targets}
                onChange={(e) => {
                  const next = { ...targets };

                  if (e.target.checked) next[i] = choices[i] ?? auto;
                  else delete next[i];

                  set(next);
                }}
              />
              <span aria-hidden="true" className={s.mini}>
                <SceneView scene={i} />
              </span>
              <span className={s.sceneName}>{scene.name}</span>
            </label>
            <Select
              label={`${scene.name} target`}
              className={s.select}
              value={choices[i] ?? auto}
              placeholder={!auto ? "Choose source" : undefined}
              invalid={i in targets && !targets[i]}
              options={[
                ...(free ? [{ value: "original", label: "Same position" }] : []),
                ...[screen, ...scene.sources].map((x) => ({
                  value: x.id,
                  label: sourceName(x, i),
                })),
              ]}
              onChange={(next) => {
                remember({ ...choices, [i]: next });
                set({ ...targets, [i]: next });
              }}
            />
          </div>
        );
      })}
      <label className={s.link}>
        <input type="checkbox" checked={linked} onChange={(e) => link(e.target.checked)} />
        Link style
      </label>

      <Actions cancel={close}>
        <Button
          variant="primary"
          disabled={!Object.keys(targets).length || Object.values(targets).includes("")}
          onClick={transfer}
        >
          <IconDuplicate size={15} />
          Copy decoration
        </Button>
      </Actions>
    </>
  );
}
