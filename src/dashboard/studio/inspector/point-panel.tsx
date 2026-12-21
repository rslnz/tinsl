import { type PointShape, pointLine } from "../../../shared/geometry/point-shape.js";
import type { Placement } from "../../../shared/scene/scene.js";
import styles from "../../inspectors/inspectors.module.css";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { IconSmoothCurve } from "../../ui/icons.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import type { Studio } from "../use-studio.js";

interface Props {
  studio: Studio;
  item: Placement;
  point: PointShape;
}

export function PointPanel({ studio, item, point }: Props) {
  function move(pointShape: PointShape, record: boolean) {
    studio.patch(item, { pointShape }, record);
  }

  function field(key: keyof PointShape, label: string) {
    return (
      <ScrubBar
        label={label}
        min={0}
        max={100}
        unit="%"
        value={Number(point[key].toFixed(2))}
        onChange={(n) => move({ ...point, [key]: n }, false)}
        onCommit={(n) => move({ ...point, [key]: n }, true)}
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
        Extend to line
      </Button>
    </AccordionCard>
  );
}
