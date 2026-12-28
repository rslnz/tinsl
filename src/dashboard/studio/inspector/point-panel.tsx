import { pixelBox } from "../../../shared/geometry/decoration-transform.js";
import {
  type PointShape,
  pointFromPosition,
  pointLine,
  pointPosition,
} from "../../../shared/geometry/point-shape.js";
import type { Placement } from "../../../shared/scene/scene.js";
import styles from "../../inspectors/inspectors.module.css";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { IconSmoothCurve } from "../../ui/icons.js";
import type { PlacementEditor } from "../shape-editor.js";
import { MAX_EXTENT } from "./coordinates.js";
import { ShapeUnits } from "./shape-units.js";
import { TransformInput } from "./transform-input.js";

interface Props {
  studio: PlacementEditor;
  item: Placement;
  point: PointShape;
}

export function PointPanel({ studio, item, point }: Props) {
  const box = pixelBox(item.target.box, studio.canvasSize);
  const [x, y] = pointPosition(box, point);

  function field(axis: keyof PointShape, label: string) {
    const horizontal = axis === "x";

    function move(value: number, record: boolean) {
      const position = pointFromPosition(box, horizontal ? [value, y] : [x, value], point);
      studio.patch(item, { pointShape: position }, record);
    }

    return (
      <TransformInput
        label={label}
        axis={axis}
        min={-MAX_EXTENT}
        max={MAX_EXTENT}
        value={horizontal ? x : y}
        update={move}
      />
    );
  }

  return (
    <AccordionCard title="Point" preferenceKey="point-shape">
      <ShapeUnits />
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
