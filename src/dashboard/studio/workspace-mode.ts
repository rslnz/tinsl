import { resumeCredentials } from "../obs/obs-preferences.js";

export type Workspace = "manual" | "obs";

const key = "tinsl-workspace";

export function initialWorkspace() {
  try {
    const last = localStorage.getItem(key);
    const hasSaved = resumeCredentials() !== null;
    const resume = last !== "manual" && hasSaved;

    return { connect: hasSaved, resume, prompt: false };
  } catch {
    return { connect: false, resume: false, prompt: false };
  }
}

export function rememberWorkspace(mode: Workspace) {
  try {
    localStorage.setItem(key, mode);
  } catch {
    // The editor can still switch modes in memory.
  }
}
