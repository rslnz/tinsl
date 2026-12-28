import { type ReactNode, useContext } from "react";
import type { Placement } from "../../../shared/scene/scene.js";
import { FieldRow } from "../../ui/field-row.js";
import { SegmentedControl } from "../../ui/segmented-control.js";
import type { Studio } from "../use-studio.js";
import { CoordinateContext } from "./coordinate-context.js";
import { coordinateSpace, type Unit } from "./coordinates.js";

export function ShapeCoordinates({
  studio,
  item,
  children,
}: {
  studio: Pick<Studio, "canvasSize" | "patch" | "line">;
  item: Placement;
  children: ReactNode;
}) {
  const { width, height } = studio.canvasSize;
  const space = coordinateSpace(item, studio.canvasSize);

  function setUnit(unit: Unit) {
    studio.patch(item, { pixelCanvas: unit === "px" ? { width, height } : undefined });
  }

  return (
    <CoordinateContext.Provider value={{ ...space, setUnit: studio.line ? undefined : setUnit }}>
      {children}
    </CoordinateContext.Provider>
  );
}

export function ShapeUnits() {
  const space = useContext(CoordinateContext);
  if (!space?.setUnit) return null;

  return (
    <FieldRow label="Units">
      <SegmentedControl<Unit>
        label="Shape units"
        value={space.unit}
        options={[
          { value: "px", label: "px", title: "Keep pixel size and offsets when resizing" },
          { value: "%", label: "%", title: "Scale with the canvas or OBS source" },
        ]}
        onChange={space.setUnit}
      />
    </FieldRow>
  );
}
