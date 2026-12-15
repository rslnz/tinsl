import { useMemo } from "react";
import type { Project } from "../../shared/scene.js";
import { Layers } from "./player.js";
import { useScenes } from "./scene-context.js";
import { SceneLayer } from "./sources.js";
import bg from "./sources.module.css";
import s from "./start.module.css";

export function Preview({ project, scene }: { project: Project; scene: number }) {
  const { scenes } = useScenes();

  const items = useMemo(() => project.items.filter((p) => p.scene === scene), [scene, project]);

  return (
    <div className={s.preview} aria-hidden="true">
      <div className={bg.scene}>
        {scenes[scene]?.sources.map((src) => (
          <SceneLayer src={src} scene={scene} key={src.id} />
        ))}

        <Layers items={items} styles={project.styles} />
      </div>
    </div>
  );
}
