import { useState } from "react";
import {
  changeInset,
  type Insets,
  insetLimit,
  insetRange,
  type Placement,
  placementInsets,
  sides,
} from "../../../shared/scene/scene.js";
import inspector from "../../inspectors/inspectors.module.css";
import { DisclosureChevron } from "../../ui/icons.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import { ResetScope } from "../../ui/shared-button.js";
import s from "./panels.module.css";

interface Props {
  item: Placement;
  patch: (delta: Partial<Placement>, record?: boolean) => void;
}

export function InsetFields({ item, patch }: Props) {
  const [expanded, toggle] = useState(false);

  const values = placementInsets(item);
  const [, , width, height] = item.target.box;
  const { min, max, value: offset } = insetRange(item);
  const count = sides.filter((side) => item.insets?.[side] !== undefined).length;

  function setSide(side: keyof Insets, value?: number, record = true) {
    patch({ insets: changeInset(item, side, value) }, record);
  }

  return (
    <>
      <ScrubBar
        label="Inset"
        disabled={count === sides.length}
        unit="px"
        value={offset}
        defaultValue={0}
        min={min}
        max={max}
        labelControl={
          <button
            type="button"
            aria-label="Inset"
            aria-expanded={expanded}
            className={s.insetDisclosure}
            onClick={() => toggle(!expanded)}
          >
            Inset <DisclosureChevron open={expanded} />
            {!expanded && count > 0 && <span className={inspector.overrideDot}>{count}</span>}
          </button>
        }
        onChange={(offset) => patch({ offset }, false)}
        onCommit={(offset) => patch({ offset })}
      />

      {expanded && (
        <ResetScope.Provider value="inset">
          <div className={s.grid}>
            {sides.map((side) => (
              <ScrubBar
                key={side}
                label={side}
                unit="px"
                value={values[side]}
                defaultValue={offset}
                min={min}
                max={insetLimit(side === "Left" || side === "Right" ? width : height)}
                overridden={item.insets?.[side] !== undefined}
                onResetOverride={() => setSide(side)}
                onChange={(value) => setSide(side, value, false)}
                onCommit={(value) => setSide(side, value)}
              />
            ))}
          </div>
        </ResetScope.Provider>
      )}
    </>
  );
}
