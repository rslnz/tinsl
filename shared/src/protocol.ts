export interface HealthResponse {
  ok: true;
  service: "tinsl-worker";
  timestamp: number;
}

export interface WidgetParams {
  label: string;
  accentColor: string;
}
