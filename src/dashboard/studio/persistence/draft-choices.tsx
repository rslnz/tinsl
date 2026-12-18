import s from "./backup-dialog.module.css";
import type { DraftPolicy } from "./import-scenes.js";

const options = [
  ["skip", "Skip these scenes"],
  ["apply", "Apply drafts with import"],
  ["discard", "Discard drafts and import"],
] as const;

interface Props {
  names: string[];
  policy: DraftPolicy;
  change: (policy: DraftPolicy) => void;
}

export function DraftChoices({ names, policy, change }: Props) {
  if (!names.length) return null;

  return (
    <fieldset className={s.drafts} aria-label="Unapplied changes">
      <details>
        <summary>
          {names.length} {names.length === 1 ? "scene" : "scenes"} with unapplied changes
        </summary>
        <ul>
          {names.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </details>
      {options.map(([value, label]) => (
        <label key={value}>
          <input
            type="radio"
            name="draft-policy"
            value={value}
            checked={policy === value}
            onChange={() => change(value)}
          />
          {value === "skip" && names.length === 1 ? "Skip this scene" : label}
        </label>
      ))}
    </fieldset>
  );
}
