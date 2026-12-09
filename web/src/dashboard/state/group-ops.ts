import { type DecorGroup, type DecorTrack, type DecorWidget, shortId } from "@tinsl/shared";

function nextGroupName(groups: readonly DecorGroup[] | undefined): string {
  const used = new Set((groups ?? []).map((g) => g.name));
  for (let i = 1; i < 1000; i++) {
    const name = `Group ${i}`;
    if (!used.has(name)) return name;
  }
  return "Group";
}

export function pruneEmptyGroups(decor: DecorWidget): DecorWidget {
  const groups = decor.groups ?? [];
  if (groups.length === 0) return decor;

  const validGroupIds = new Set(groups.map((g) => g.id));
  const usedGroupIds = new Set<string>();
  const tracks = decor.tracks.map((t) => {
    if (!t.groupId) return t;
    if (!validGroupIds.has(t.groupId)) {
      const { groupId: _removed, ...rest } = t;
      return rest;
    }
    usedGroupIds.add(t.groupId);
    return t;
  });

  const nextGroups = groups.filter((g) => usedGroupIds.has(g.id));
  return {
    ...decor,
    groups: nextGroups.length > 0 ? nextGroups : undefined,
    tracks,
  };
}

function packTracksTogether(
  tracks: readonly DecorTrack[],
  memberIds: ReadonlySet<string>,
  anchorIndex: number,
): DecorTrack[] {
  const members: DecorTrack[] = [];
  const others: DecorTrack[] = [];
  let insertAt = 0;

  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    if (!track) continue;
    if (memberIds.has(track.id)) {
      members.push(track);
    } else {
      others.push(track);
      if (i <= anchorIndex) insertAt = others.length;
    }
  }

  return [...others.slice(0, insertAt), ...members, ...others.slice(insertAt)];
}

export function createGroupFromTracks(
  decor: DecorWidget,
  trackIds: readonly string[],
  name?: string,
): { decor: DecorWidget; groupId: string } | null {
  const idSet = new Set(trackIds);
  const existing = decor.tracks.filter((t) => idSet.has(t.id));
  if (existing.length < 2) return null;

  const group: DecorGroup = {
    id: shortId("g"),
    name: name?.trim() || nextGroupName(decor.groups),
  };

  let highestIdx = 0;
  const tagged = decor.tracks.map((t, idx) => {
    if (!idSet.has(t.id)) return t;
    highestIdx = idx;
    return { ...t, groupId: group.id };
  });

  const packed = packTracksTogether(tagged, idSet, highestIdx);
  const nextDecor = pruneEmptyGroups({
    ...decor,
    groups: [...(decor.groups ?? []), group],
    tracks: packed,
  });
  return { decor: nextDecor, groupId: group.id };
}

export function ungroupById(decor: DecorWidget, groupId: string): DecorWidget {
  const tracks = decor.tracks.map((t) => {
    if (t.groupId !== groupId) return t;
    const { groupId: _removed, ...rest } = t;
    return rest;
  });
  const nextGroups = (decor.groups ?? []).filter((g) => g.id !== groupId);
  return {
    ...decor,
    groups: nextGroups.length > 0 ? nextGroups : undefined,
    tracks,
  };
}

export function addTracksToGroup(
  decor: DecorWidget,
  trackIds: readonly string[],
  groupId: string,
): DecorWidget {
  if (!(decor.groups ?? []).some((g) => g.id === groupId)) return decor;
  const idSet = new Set(trackIds);
  const memberIds = new Set<string>(idSet);
  let anchorIdx = -1;

  const tagged = decor.tracks.map((t, idx) => {
    if (t.groupId === groupId) {
      memberIds.add(t.id);
      anchorIdx = idx;
      return t;
    }
    if (idSet.has(t.id)) return { ...t, groupId };
    return t;
  });

  const packed = anchorIdx >= 0 ? packTracksTogether(tagged, memberIds, anchorIdx) : tagged;
  return pruneEmptyGroups({ ...decor, tracks: packed });
}

export function removeTracksFromGroup(
  decor: DecorWidget,
  trackIds: readonly string[],
): DecorWidget {
  const idSet = new Set(trackIds);
  const tracks = decor.tracks.map((t) => {
    if (!idSet.has(t.id) || !t.groupId) return t;
    const { groupId: _removed, ...rest } = t;
    return rest;
  });
  return pruneEmptyGroups({ ...decor, tracks });
}

export function toggleGroupVisible(decor: DecorWidget, groupId: string): DecorWidget {
  const members = decor.tracks.filter((t) => t.groupId === groupId);
  if (members.length === 0) return decor;
  const anyVisible = members.some((t) => t.visible !== false);
  const tracks = decor.tracks.map((t) =>
    t.groupId === groupId ? { ...t, visible: !anyVisible } : t,
  );
  return { ...decor, tracks };
}

export function deleteGroup(decor: DecorWidget, groupId: string): DecorWidget {
  const tracks = decor.tracks.filter((t) => t.groupId !== groupId);
  const nextGroups = (decor.groups ?? []).filter((g) => g.id !== groupId);
  return {
    ...decor,
    groups: nextGroups.length > 0 ? nextGroups : undefined,
    tracks,
  };
}

export function duplicateGroup(
  decor: DecorWidget,
  groupId: string,
): { decor: DecorWidget; groupId: string; newTrackIds: string[] } | null {
  const srcGroup = (decor.groups ?? []).find((g) => g.id === groupId);
  const members = decor.tracks.filter((t) => t.groupId === groupId);
  if (!srcGroup || members.length === 0) return null;

  const copyGroup: DecorGroup = {
    id: shortId("g"),
    name: `${srcGroup.name} Copy`,
  };
  const clones: DecorTrack[] = members.map((src) => {
    const copy: DecorTrack = structuredClone(src);
    copy.id = shortId("t");
    copy.groupId = copyGroup.id;
    copy.effects = copy.effects.map((e) => ({ ...e, id: shortId("e") }));
    return copy;
  });

  return {
    decor: {
      ...decor,
      groups: [...(decor.groups ?? []), copyGroup],
      tracks: [...decor.tracks, ...clones],
    },
    groupId: copyGroup.id,
    newTrackIds: clones.map((t) => t.id),
  };
}

export function renameGroup(decor: DecorWidget, groupId: string, name: string): DecorWidget {
  const trimmed = name.trim();
  if (!trimmed) return decor;
  const groups = (decor.groups ?? []).map((g) => (g.id === groupId ? { ...g, name: trimmed } : g));
  return { ...decor, groups };
}
