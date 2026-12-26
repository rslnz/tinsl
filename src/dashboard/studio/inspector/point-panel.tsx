import { type PointShape, pointLine } from "../../../shared/geometry/point-shape.js";
import { H, type Placement, W } from "../../../shared/scene/scene.js";
import styles from "../../inspectors/inspectors.module.css";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { IconSmoothCurve } from "../../ui/icons.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import type { PlacementEditor } from "../shape-editor.js";

interface Props {
  studio: PlacementEditor;
  item: Placement;
  point: PointShape;
}

export function PointPanel({ studio, item, point }: Props) {
  const { canvasSize } = studio;
  const maxPx = {
    x: Math.max(1, Math.round((item.target.box[2] / W) * canvasSize.width)),
    y: Math.max(1, Math.round((item.target.box[3] / H) * canvasSize.height)),
  };

  function move(pointShape: PointShape, record: boolean) {
    studio.patch(item, { pointShape }, record);
  }

  function field(key: keyof PointShape, label: string) {
    const span = maxPx[key];
    const px = Math.round((point[key] / 100) * span);
    const toPct = (nextPx: number) =>
      Math.max(0, Math.min(100, Number(((nextPx / span) * 100).toFixed(4))));

    return (
      <ScrubBar
        label={label}
        min={0}
        max={span}
        step={1}
        unit="px"
        value={px}
        onChange={(n) => move({ ...point, [key]: toPct(n) }, false)}
        onCommit={(n) => move({ ...point, [key]: toPct(n) }, true)}
      />
    );
  }

  return (
    <AccordionCard title="Point" preferenceKey="point-shape">
      <div className={styles.pairGrid}>
        {field("x", "Center X")}
        {field("y", "Center Y")}
      </div>
      <Button
        onClick={() => {
          const points = pointLine(item.target.box, point);
          if (points.length) studio.editPath(points, false);
        }}
        title="Shift+click the canvas to choose the end point"
      >
        <IconSmoothCurve size={15} />
        Convert to line
      </Button>
    </AccordionCard>
  );
}
