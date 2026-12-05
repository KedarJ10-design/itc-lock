export type CloudLogSeverity = "INFO" | "WARNING" | "ERROR";

export function logCloudEvent(
  severity: CloudLogSeverity,
  event: string,
  data: Record<string, unknown> = {}
): void {
  const payload = {
    severity,
    event,
    service: "itc-lock",
    timestamp: new Date().toISOString(),
    ...data,
  };
  if (severity === "ERROR") {
    console.error(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}
