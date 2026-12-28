import { createContext, useContext } from "react";
import type { Video } from "../../shared/geometry/obs-geometry.js";
import type { Project, Scene } from "../../shared/scene/scene.js";

export const noScenes: Scene[] = [];

export interface SceneList {
  scenes: Scene[];
  video?: Video;
  program: number;
  scope: string;
  writable?: boolean;
  published?: Map<string, Project>;
  complete?: Set<string>;
}

export const SceneContext = createContext<SceneList>({
  scenes: noScenes,
  program: 0,
  scope: "",
});

export function useScenes(): SceneList {
  return useContext(SceneContext);
}
