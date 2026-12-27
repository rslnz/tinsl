import { createContext, useContext, useEffect, useRef, useState } from "react";
import { blank, H, type Source, W } from "../../../shared/scene/scene.js";
import type { ObsClient } from "../../obs/client.js";
import type { Catalog } from "../obs/scenes.js";
import { useScenes } from "../scene-context.js";
import s from "./sources.module.css";

type Feed = { client: ObsClient; catalog: Catalog; frames: Map<string, Promise<string>> };

export const PreviewContext = createContext<Feed | null>(null);

async function screenshot(client: ObsClient, sourceName: string) {
  const { imageData } = await client.request("GetSourceScreenshot", {
    sourceName,
    imageFormat: "png",
    imageWidth: 960,
    imageHeight: 540,
  });

  return typeof imageData === "string" && imageData.startsWith("data:image/png;base64,")
    ? imageData
    : "";
}

export function SceneLayer({ src, scene }: { src: Source; scene: number }) {
  const { scenes } = useScenes();

  const feed = useContext(PreviewContext);

  const frame = feed?.catalog.previews.get(JSON.stringify([scenes[scene]?.name, src.id]));

  const [image, set] = useState(frame?.url ?? "");

  useEffect(() => {
    if (!feed || !frame || !src.input) {
      set("");
      return;
    }

    const input = src.input;
    let active = true;
    let task = feed.frames.get(input);
    if (!task) {
      task = screenshot(feed.client, input).catch(() => "");
      feed.frames.set(input, task);
    }

    const currentTask = task;
    void currentTask.then((url) => {
      if (!url && feed.frames.get(input) === currentTask) feed.frames.delete(input);
      frame.url = url;

      if (active) set(url);
    });

    return () => {
      active = false;
    };
  }, [feed, frame, src.input]);

  const [x, y, w, h] = src.box;
  const [l, t, r, b] = frame?.crop ?? [0, 0, 0, 0];
  const cw = Math.max(0.001, 1 - l - r),
    ch = Math.max(0.001, 1 - t - b);

  return (
    <div
      className={s.source}
      style={{
        left: `${((x + w / 2) / W) * 100}%`,
        top: `${((y + h / 2) / H) * 100}%`,
        width: `${(frame?.width ?? w / W) * 100}%`,
        height: `${(frame?.height ?? h / H) * 100}%`,
        transform: `translate(-50%,-50%) rotate(${frame?.rotation ?? 0}deg) scale(${frame?.flipX ? -1 : 1},${frame?.flipY ? -1 : 1})`,
        zIndex: src.z,
      }}
    >
      {image ? (
        <img
          alt=""
          src={image}
          style={{
            width: `${100 / cw}%`,
            height: `${100 / ch}%`,
            left: `${(-100 * l) / cw}%`,
            top: `${(-100 * t) / ch}%`,
          }}
        />
      ) : (
        <span>{src.name}</span>
      )}
    </div>
  );
}

function SceneView({ scene }: { scene: number }) {
  const { scenes } = useScenes();

  return (
    <div className={s.scene}>
      {scene !== blank &&
        scenes[scene]?.sources.map((src) => <SceneLayer key={src.id} src={src} scene={scene} />)}
    </div>
  );
}

export function LazySceneView({ scene, className }: { scene: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "120px" },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  return (
    <span ref={ref} className={className}>
      {visible && <SceneView scene={scene} />}
    </span>
  );
}
