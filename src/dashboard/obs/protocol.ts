import type { OBSEventTypes, OBSRequestTypes, OBSResponseTypes } from "obs-websocket-js";

type JsonObject = OBSRequestTypes["SetInputSettings"]["inputSettings"];
type Source = { sourceName: string };
type SceneItem = { sceneName: string; sceneItemId: number };

// Private settings are available on recent OBS hosts but absent from the generated 5.0.9 types.
type Requests = OBSRequestTypes & {
  GetSourcePrivateSettings: Source;
  SetSourcePrivateSettings: Source & { sourceSettings: JsonObject };
  GetSceneItemPrivateSettings: SceneItem;
  SetSceneItemPrivateSettings: SceneItem & { sceneItemSettings: JsonObject };
};

type Responses = OBSResponseTypes & {
  GetSourcePrivateSettings: { sourceSettings: JsonObject };
  SetSourcePrivateSettings: undefined;
  GetSceneItemPrivateSettings: { sceneItemSettings: JsonObject };
  SetSceneItemPrivateSettings: undefined;
};

export type ObsRequest = keyof Requests & keyof Responses;

// OBS accepts either a name or a UUID. The generated declarations mark both optional.
type Selector<Data, Target extends string> = `${Target}Name` | `${Target}Uuid` extends keyof Data
  ? Record<`${Target}Name`, string> | Record<`${Target}Uuid`, string>
  : unknown;

type Params<T> = T & Selector<T, "input"> & Selector<T, "scene"> & Selector<T, "source">;

type Args<T> = [T] extends [undefined]
  ? []
  : Record<never, never> extends T
    ? [data?: T]
    : [data: T];

export type ObsArgs<T extends ObsRequest> = Args<Params<Requests[T]>>;

// Empty payloads are normalized to {}. Generic JSON bags still need runtime narrowing.
type Field<T> = T extends JsonObject ? unknown : T extends JsonObject[] ? unknown[] : T;
type Fields<T> = { [K in keyof T]?: Field<T[K]> };

export type ObsReply<T extends ObsRequest> = [Responses[T]] extends [undefined]
  ? Promise<void>
  : Promise<Fields<Responses[T]>>;

export type ObsEventName = keyof OBSEventTypes;

type EventData<T extends ObsEventName> = T extends "CustomEvent"
  ? Record<string, unknown>
  : [OBSEventTypes[T]] extends [undefined]
    ? Record<never, never>
    : Fields<OBSEventTypes[T]>;

type ObsEvent = {
  [T in ObsEventName]: [type: T, data: EventData<T>];
}[ObsEventName];

export type ObsListener = (...event: ObsEvent) => void;
