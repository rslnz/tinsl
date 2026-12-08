const DEFAULT_WORKER_URL = "http://localhost:8787";

export const WORKER_URL = (import.meta.env.VITE_WORKER_URL ?? DEFAULT_WORKER_URL).replace(
  /\/+$/,
  "",
);
