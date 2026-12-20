import { screen, sourceKey } from "../../../shared/scene/scene.js";
import { IconFeedback, IconGitHub } from "../../ui/icons.js";
import type { State } from "../obs/use-output.js";
import s from "../studio.module.css";
import type { Studio } from "../use-studio.js";
import { Navigation } from "./navigation.js";
import { SourceList } from "./source-tree.js";
import st from "./source-tree.module.css";
import { WidgetPicker } from "./widget-picker.js";
import { SourceSettings, WidgetSettings } from "./widget-settings.js";
import { WidgetTree } from "./widget-tree.js";

interface SourcePanelProps {
  output: State;
  studio: Studio;
  inspect: () => void;
}

export function SourcePanel({ output, studio, inspect }: SourcePanelProps) {
  const { scene, go, items, item, focus, target, anchor } = studio;
  const activeSource = item?.target ?? anchor ?? screen;
  const activeKey = sourceKey(activeSource);
  const sourceItems = items.filter((entry) => sourceKey(entry.target) === activeKey);

  return (
    <aside className={s.left}>
      <Navigation output={output} scene={scene} go={go} />

      <div
        className={s.sourceList}
        data-view-scroll="sources"
        data-widget={!!studio.layout}
        key={scene}
      >
        {studio.layout ? (
          <>
            <div className={st.sourceSection}>
              <WidgetPicker session={output.session} />
            </div>
            <WidgetSettings studio={studio} layout={studio.layout} />
            <WidgetTree studio={studio} session={output.session} inspect={inspect} />
          </>
        ) : (
          <>
            <SourceList
              scene={scene}
              items={items}
              styles={studio.styles}
              session={output.session}
              active={activeSource}
              onSelect={(src) => {
                const key = sourceKey(src);
                const first = items.find((entry) => sourceKey(entry.target) === key);
                if (first) focus(first.id, src);
                else {
                  focus("");
                  target(src);
                }
              }}
              onRemove={(src) => {
                const key = sourceKey(src);
                studio.removeGroup(items.filter((entry) => sourceKey(entry.target) === key));
                if (key === activeKey) target(screen);
              }}
            />
            <SourceSettings source={activeSource} studio={studio} />
            <WidgetTree
              key={activeKey}
              studio={studio}
              session={output.session}
              inspect={inspect}
              target={activeSource}
              items={sourceItems}
            />
          </>
        )}
      </div>

      <footer className={s.sidebarFooter}>
        <a
          href="https://github.com/rslnz/tinsl"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub"
          title="GitHub"
          className={s.sidebarLink}
        >
          <IconGitHub />
        </a>
        <a
          href="https://forms.gle/9G3pxEXWYU4bFF5T8"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Send feedback"
          title="Send feedback"
          className={s.sidebarLink}
        >
          <IconFeedback />
        </a>
      </footer>
    </aside>
  );
}
