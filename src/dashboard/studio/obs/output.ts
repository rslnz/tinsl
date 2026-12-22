import { UnsupportedDecorations } from "../../../shared/decoration-format.js";
import { isRecord } from "../../../shared/index.js";
import { normalizeWidgetUrl } from "../../../shared/routes.js";
import {
  batchesFor,
  type OutputBatch,
  outputFrame,
  translatedBox,
} from "../../../shared/scene/output.js";
import { type Box, type Scene, sourceName } from "../../../shared/scene/scene.js";
import { refreshBindings, saveBinding, widgetUrl } from "../../obs/bindings.js";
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
  confirmedChannel,
  createChannel,
  requireExisting,
  restoredOutput,
} from "./channels.js";
import { canAlign, positionFrame, positionLayer } from "./frame-position.js";
import { type BatchChange, planPublication } from "./publication.js";
import {
  type Catalog,
  collection,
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

  private async verify(scene: Scene) {
    const names = this.catalog.outputItems.get(scene.name)?.keys() ?? [];
    for (const name of names)
      if (this.catalog.incompatible?.has(name))
        throw new UnsupportedDecorations(this.catalog.incompatible.get(name));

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

  private async attach(
    scene: Scene,
    channel: Channel,
    batch: OutputBatch,
    box: Box,
    enabled: boolean,
  ) {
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
      enabled,
    );

    if (added) this.catalog.outputItems.get(scene.name)?.set(inputName, enabled);
    binding.inputName = inputName;
    await saveBinding(address, key, binding);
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

      await this.verify(scene);
      await positionFrame(this.session.client, scene, match, record.archive.box, undefined, false);
    }
  }

  private async prepareChannel(
    scene: Scene,
    channel: Channel,
    { batch, before, enabled, move }: BatchChange,
  ) {
    const { binding } = channel;
    const crop = (await requests(this.session.client)).has("SetSceneItemTransform");
    const frame = outputFrame(batch, this.catalog, crop);

    this.check();
    if (!binding.inputName) await this.attach(scene, channel, batch, frame.box, enabled);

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
    if (!binding.revision || move || (before && before.level !== batch.level)) {
      await positionLayer(this.session.client, scene, match, batch.level);
      this.check();
    }

    if (!binding.revision && target && target.id !== "screen")
      await positionFrame(this.session.client, scene, match, box, undefined, true);

    return { match, name, previous, old, translated, box, target, config: frame.config };
  }

  private async publish(scene: Scene, change: BatchChange, resume: boolean) {
    const { batch } = change;
    const prefix = prefixFor(this.catalog.scope, scene);
    const key = prefix + batch.key;
    const channel = change.channel ?? (await createChannel(this.session.address, key));
    const { binding } = channel;
    const { match, name, previous, old, translated, box, target, config } =
      await this.prepareChannel(scene, channel, change);
    const fresh = binding.revision === 0;
    const current =
      translated && !fresh
        ? binding
        : await this.sender(binding.id).publish(
            { key, box, config },
            binding,
            fresh || !!binding.pending,
            change.move ? { from: channel.key, prefix } : undefined,
          );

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
    await saveBinding(this.session.address, key, current);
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
    await saveBinding(this.session.address, channel.key, null);
  }

  private checkPlan(scene: Scene, channels: Channel[], plan: ReturnType<typeof planPublication>) {
    const confirmed = (c: Channel) => confirmedChannel(this.catalog, scene, c);
    const known = new Set(channels.map(({ binding }) => binding.inputName));
    const present = this.catalog.outputItems.get(scene.name);
    const unidentified = [...(present?.keys() ?? [])].some((name) => !known.has(name));
    if (unidentified && plan.changes.some(({ channel }) => !channel))
      throw Error("Cannot identify all decorations. Refresh scenes first.");

    const unsafe = plan.changes.some(
      ({ channel }) =>
        channel?.binding.inputName &&
        channel.binding.revision &&
        !channel.binding.pending &&
        !confirmed(channel),
    );
    if (unsafe || !plan.removed.every(confirmed))
      throw Error("Cannot verify OBS decorations. Refresh scenes first.");
  }

  async sync(scene: Scene, output?: Output, previous?: Output, mode: SyncMode = "edit") {
    if (!output && mode !== "edit") return;
    await this.verify(scene);
    await refreshBindings(this.session.address, prefixFor(this.catalog.scope, scene));
    const present = this.catalog.outputItems.get(scene.name);
    const channels = channelList(this.session.address, this.catalog.scope, scene).filter(
      ({ binding }) => !binding.inputName || present?.has(binding.inputName),
    );

    const prefix = prefixFor(this.catalog.scope, scene);
    const plan = planPublication(prefix, channels, output, previous);
    if (mode !== "edit") requireExisting(channels, prefix, plan.batches);
    this.checkPlan(scene, channels, plan);

    for (const change of plan.changes) await this.publish(scene, change, mode === "resume");

    if (mode === "resume" && plan.unchanged.size) await this.align(scene, plan.unchanged);
    if (mode === "edit") {
      for (const channel of plan.removed) await this.remove(scene, channel);
    }

    if (output) this.catalog.published.set(scene.key, output.project);
    else this.catalog.published.delete(scene.key);
    this.catalog.version = await commitVersion(this.session.client, this.catalog.group);
  }
}
