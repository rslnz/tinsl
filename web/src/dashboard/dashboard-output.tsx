import type { EditorWidget, FramePads } from "@tinsl/shared";
import { ExportFooter } from "./export-footer.js";
import { downloadWidgetHtml } from "./export-html.js";
import { ObsDialog } from "./obs/obs-dialog.js";
import type { useDashboardExport } from "./use-dashboard-export.js";

interface OutputProps {
  widget: EditorWidget;
  pads: FramePads;
  output: ReturnType<typeof useDashboardExport>;
}

export function DashboardOutput({ widget, pads, output }: OutputProps) {
  return (
    <ExportFooter
      onConnectObs={() => {
        output.obs.openSettings();
        output.setObsOpen(true);
      }}
      obsStatus={output.obs.summary}
      sourceLinked={output.obs.sourceLinked}
      hasLocalAssets={output.hasLocalAssets}
      urlTooLong={output.obsUrl.length > 4000}
      copied={output.copied}
      onCopyUrl={output.handleCopyUrl}
      onExportHtml={() => void downloadWidgetHtml(widget.config, pads)}
    />
  );
}

export function DashboardObsDialog({ output }: Pick<OutputProps, "output">) {
  if (!output.obsOpen) return null;

  return <ObsDialog obs={output.obs} onClose={() => output.setObsOpen(false)} />;
}
