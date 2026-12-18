import { type EditorWidget, isRecord } from "../../../shared/index.js";
import { normalizeWidgetUrl } from "../../../shared/routes.js";
import {
  batchesFor,
  type OutputBatch,
  outputFrame,
  translatedBox,
} from "../../../shared/scene/output.js";
import { type Box, type Scene, sourceName } from "../../../shared/scene/scene.js";
import { saveBinding, widgetUrl } from "../../obs/bindings.js";
import { checkpoint } from "../../obs/checkpoint.js";
import { commitVersion, readVersion } from "../../obs/coordination.js";
import { requests } from "../../obs/features.js";
import { prefixFor, saveArchive, verifyItem } from "../../obs/scene-archive.js";
import { attachSource } from "../../obs/sources.js";
import type { ObsSession } from "../../obs/use-obs-connection.js";
import { WidgetPublisher } from "../../obs/widget-publisher.js";
import {
  type Channel,
  channelList,
  createChannel,
  requireExisting,
  restoredOutput,
} from "./channels.js";
import { canAlign, type FrameItem, positionFrame } from "./frame-position.js";
import {
  type Catalog,
  collection,
  itemKey,
  itemsIn,
  readVideo,
  sameSources,
  sceneKey,
  sourcesIn,
} from "./scenes.js";
import type { Output, SyncMode } from "./use-output.js";

export class StudioOutput {
  private senders = new Map<string, WidgetPublisher>();
  private closed = false;
  busy = false;
  revision = 0;

  constructor(
    private session: ObsSession,
    private catalog: Catalog,
  ) {}

  updateCatalog(catalog: Catalog) {
    const sameOutputs = this.catalog.outputItems === catalog.outputItems;
    this.catalog = catalog;
    if (sameOutputs || !this.senders.size) return;

    const present = new Set<string>();

    for (const scene of catalog.entries) {
      const names = catalog.outputItems.get(scene.name);
      for (const { binding } of channelList(this.session.address, catalog.scope, scene)) {
        if (binding.inputName && names?.has(binding.inputName)) present.add(binding.id);
      }
    }

    for (const [id, sender] of this.senders) {
      if (present.has(id)) continue;

      sender.close();
      this.senders.delete(id);
    }
  }

  close() {
    this.closed = true;

    for (const publisher of this.senders.values()) publisher.close();

    this.senders.clear();
  }

  restored(scene: Scene, output: Output): Output | undefined {
    return restoredOutput(this.session.address, this.catalog, scene, output);
  }

  private check() {
    if (this.closed) throw Error("The OBS connection changed.");
  }

  private async verify(scene: Scene, checkSources: boolean) {
    const { client, address } = this.session;

    const [group, video, { scenes }, version] = await Promise.all([
      collection(client),
      readVideo(client),
      client.request("GetSceneList"),
      readVersion(client, this.catalog.group),
    ]);

    this.check();

    if (
      version !== this.catalog.version ||
      JSON.stringify([address, group]) !== this.catalog.scope ||
      sceneKey(scenes, scene.name) !== scene.key ||
      video.width !== this.catalog.width ||
      video.height !== this.catalog.height
    )
      throw Error("OBS settings changed. Refresh scenes first.");

    if (!checkSources) return;

    const rows = await itemsIn(client, scene.name);
    this.check();

    const owned = new Set(this.catalog.outputItems.get(scene.name)?.keys());
    const sources = sourcesIn(rows, video, owned);

    if (!sameSources(sources, scene.sources))
      throw Error("OBS sources changed. Refresh scenes first.");
  }

  private async target(scene: Scene, channel: Channel) {
    const { client } = this.session;

    const name = channel.binding.inputName;
    if (!name) return;

    const rows = await itemsIn(client, scene.name);
    const matches = rows.filter((r) => r.sourceName === name);
    const row = matches[0];

    if (!row && !this.catalog.outputItems.get(scene.name)?.has(name)) return;

    if (matches.length !== 1 || typeof row?.sceneItemId !== "number")
      throw Error("OBS source changed. Refresh scenes first.");

    const { inputSettings } = await client.request("GetInputSettings", { inputName: name });

    if (
      !isRecord(inputSettings) ||
      normalizeWidgetUrl(inputSettings.url) !== widgetUrl(channel.binding)
    )
      throw Error("OBS source changed. Refresh scenes first.");

    await verifyItem(client, scene.name, row.sceneItemId, channel.binding.id);
    this.check();
    return { row, rows, sceneName: scene.name, sceneItemId: row.sceneItemId };
  }

  private async attach(scene: Scene, channel: Channel, batch: OutputBatch, box: Box) {
    const { address, client } = this.session;
    const { binding, key } = channel;
    const target = batch.items[0]?.target;
    const label = target ? sourceName(target, batch.items[0]?.scene ?? 0) : scene.name;

    const { inputName, added } = await attachSource(
      client,
      binding,
      label,
      scene.name,
      box[2],
      box[3],
    );

    if (added) this.catalog.outputItems.get(scene.name)?.set(inputName, true);
    binding.inputName = inputName;
    saveBinding(address, key, binding);
    this.check();
  }

  private sender(id: string): WidgetPublisher {
    const sender = this.senders.get(id) ?? new WidgetPublisher(this.session);
    this.senders.set(id, sender);
    return sender;
  }

  async restore(): Promise<void> {
    const crop = (await requests(this.session.client)).has("SetSceneItemTransform");

    for (const [name, { binding, archive }] of this.catalog.archives) {
      const scene = this.catalog.entries.find((entry) => entry.key === archive.scene);
      if (!scene || !this.catalog.outputItems.get(scene.name)?.has(name)) continue;

      const batch = batchesFor(archive.project).values().next().value;
      if (!batch) continue;

      const key = prefixFor(this.catalog.scope, scene) + batch.key;
      this.check();
      try {
        if (!(await this.target(scene, { key, binding }))) continue;

        const { config } = outputFrame(batch, this.catalog, crop);
        await this.sender(binding.id).restore(binding, config);
      } catch {
        this.check();
      }
    }
  }

  async align(scene: Scene, unchanged?: Set<string>) {
    const project = this.catalog.published.get(scene.key);
    if (!project || !(await requests(this.session.client)).has("SetSceneItemTransform")) return;

    const channels = channelList(this.session.address, this.catalog.scope, scene);
    const prefix = prefixFor(this.catalog.scope, scene);

    for (const batch of batchesFor(project).values()) {
      if (unchanged?.has(batch.key) === false) continue;

      const target = batch.items[0]?.target;
      if (!target?.input) continue;

      const channel = channels.find((item) => item.key === prefix + batch.key);
      if (!channel?.binding.inputName) continue;

      const record = this.catalog.archives.get(channel.binding.inputName);
      if (record?.binding.id !== channel.binding.id || record.rolledBack) continue;

      const match = await this.target(scene, channel);
      if (!canAlign(scene, target, match)) continue;

      await this.verify(scene, true);
      await positionFrame(this.session.client, scene, match, record.archive.box, undefined, false);
    }
  }

  private async prepareChannel(
    scene: Scene,
    channel: Channel,
    batch: OutputBatch,
    before?: OutputBatch,
  ) {
    const { binding } = channel;
    const crop = (await requests(this.session.client)).has("SetSceneItemTransform");
    const frame = outputFrame(batch, this.catalog, crop);

    this.check();
    if (!binding.inputName) await this.attach(scene, channel, batch, frame.box);

    const match = await this.target(scene, channel);
    const name = binding.inputName;
    if (!match || !name) throw Error("OBS source unavailable. Refresh scenes.");

    const previous = this.catalog.archives.get(name);
    const old = previous?.archive.box ?? (before && outputFrame(before, this.catalog, crop).box);
    const translated = crop && before && old && translatedBox(before, batch, old, this.catalog);
    const box = translated || frame.box;
    const target = crop ? batch.items[0]?.target : undefined;

    // A new live widget is transparent until the first snapshot. Prepare it
    // even if OBS created the input but its response never reached us.
    if (binding.revision === 0) await this.initialize(scene, match, batch, crop ? box : undefined);

    return { match, name, previous, old, translated, box, target, config: frame.config };
  }

  private async publish(
    scene: Scene,
    channel: Channel,
    batch: OutputBatch,
    resume: boolean,
    before?: OutputBatch,
  ) {
    const { binding, key } = channel;
    const { match, name, previous, old, translated, box, target, config } =
      await this.prepareChannel(scene, channel, batch, before);
    const fresh = binding.revision === 0;
    const editor: EditorWidget = {
      id: key,
      name: scene.name,
      size: { w: box[2], h: box[3] },
      allowOverflow: false,
      config,
    };

    const current =
      translated && !fresh
        ? binding
        : await this.sender(binding.id).publish(editor, binding, fresh);

    this.check();
    if (!fresh && target && target.id !== "screen") {
      const relative = resume && canAlign(scene, target, match) ? undefined : old;
      await positionFrame(this.session.client, scene, match, box, relative, false);
    }

    const record = await saveArchive(this.session, {
      scene,
      batch,
      binding: current,
      box,
      previous,
      sceneItemId: match.sceneItemId,
      moved: !!translated,
    });

    if (record) this.catalog.archives.set(name, record);
  }

  private async initialize(scene: Scene, match: FrameItem, batch: OutputBatch, box?: Box) {
    const { level } = batch;
    const { row, rows, sceneItemId } = match;
    const sceneName = scene.name;
    const { client } = this.session;
    const lower = scene.sources.find((src) => src.z < level);
    const rest = rows.filter((r) => r.sceneItemId !== sceneItemId);

    const anchor = lower
      ? rest.findIndex((r) => r.sourceName === lower.input && lower.id === itemKey(r))
      : -1;

    if (lower && anchor < 0) throw Error("OBS sources changed. Refresh scenes first.");

    const index = anchor + 1;

    if (index !== row.sceneItemIndex)
      await client.request("SetSceneItemIndex", {
        sceneName,
        sceneItemId,
        sceneItemIndex: index,
      });
    this.check();
    if (box && batch.items[0]?.target.id !== "screen")
      await positionFrame(client, scene, match, box, undefined, true);
  }

  private async remove(scene: Scene, channel: Channel) {
    const match = await this.target(scene, channel);

    if (match) {
      const { sceneName, sceneItemId } = match;

      await this.session.client.request("RemoveSceneItem", { sceneName, sceneItemId });
    }

    await checkpoint(this.session.client, channel.binding.id);
    this.catalog.archives.delete(channel.binding.inputName ?? "");
    this.catalog.outputItems.get(scene.name)?.delete(channel.binding.inputName ?? "");

    this.senders.get(channel.binding.id)?.close();
    this.senders.delete(channel.binding.id);
    saveBinding(this.session.address, channel.key, null);
  }

  private async apply(
    scene: Scene,
    output: Output,
    previous: Output | undefined,
    channels: Channel[],
    mode: SyncMode,
  ) {
    const prefix = prefixFor(this.catalog.scope, scene);
    const before = previous && batchesFor(previous.project);
    const batches = batchesFor(output.project);

    if (mode !== "edit") requireExisting(channels, prefix, batches);

    const unchanged = new Set<string>();

    for (const batch of batches.values()) {
      if (JSON.stringify(batch) === JSON.stringify(before?.get(batch.key))) {
        unchanged.add(batch.key);
        continue;
      }

      const key = prefix + batch.key;
      const existing = channels.find((entry) => entry.key === key);
      if (!existing && batch.items.every((item) => item.hidden)) continue;
      const channel = existing ?? (await createChannel(this.session.address, key));
      await this.publish(scene, channel, batch, mode === "resume", before?.get(batch.key));
    }

    if (mode === "resume" && unchanged.size) await this.align(scene, unchanged);
    if (mode !== "edit") return;

    await this.prune(scene, channels, prefix, batches);
  }

  private async prune(
    scene: Scene,
    channels: Channel[],
    prefix: string,
    batches: Map<string, OutputBatch>,
  ) {
    for (const channel of channels) {
      if (!batches.has(channel.key.slice(prefix.length))) await this.remove(scene, channel);
    }
  }

  async sync(scene: Scene, output?: Output, previous?: Output, mode: SyncMode = "edit") {
    await this.verify(scene, !!output);
    const present = this.catalog.outputItems.get(scene.name);
    const channels = channelList(this.session.address, this.catalog.scope, scene).filter(
      ({ binding }) => !binding.inputName || present?.has(binding.inputName),
    );

    if (!output) {
      if (mode !== "edit") return;

      for (const channel of channels) await this.remove(scene, channel);
      this.catalog.published.delete(scene.key);
    } else {
      await this.apply(scene, output, previous, channels, mode);
      this.catalog.published.set(scene.key, output.project);
    }

    this.catalog.version = await commitVersion(this.session.client, this.catalog.group);
  }
}
