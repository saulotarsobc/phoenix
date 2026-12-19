export const bytesPerGb = 1_000_000_000;

export function describeError(error: unknown) {
  return error instanceof Error
    ? error.message.replace(
        /^Error invoking remote method '[^']+': (?:Error: )?/,
        "",
      )
    : "Não foi possível concluir a operação.";
}

export function number(value: number | null | undefined, digits = 0) {
  return value == null
    ? "—"
    : value.toLocaleString("pt-BR", { maximumFractionDigits: digits });
}

export function percent(value: number | null | undefined, digits = 0) {
  return value == null ? "—" : `${number(value, digits)}%`;
}

export function gigabytes(value: number | null | undefined, digits = 1) {
  return value == null ? "—" : number(value / bytesPerGb, digits);
}

export function usage(reading?: { used: number; total: number } | null) {
  return reading && reading.total ? (reading.used / reading.total) * 100 : null;
}

export function time(timestamp: number, seconds = false) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(timestamp);
}

export function date(timestamp: number) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(timestamp);
}

export function uptime(seconds: number | null) {
  if (seconds === null) return "—";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days ? `${days} d` : "", hours ? `${hours} h` : "", `${minutes} min`]
    .filter(Boolean)
    .join(" ");
}

const appNames: Record<string, string> = {
  "com.sec.android.app.launcher": "One UI Home",
  "com.android.chrome": "Chrome",
  "com.whatsapp": "WhatsApp",
  "com.instagram.android": "Instagram",
  "com.twitter.android": "X",
  "com.android.systemui": "Interface do sistema",
  "com.sec.android.app.sbrowser": "Samsung Internet",
  "com.sec.android.app.shealth": "Samsung Health",
  "com.google.android.gms": "Google Play Services",
  "com.google.android.youtube": "YouTube",
  "com.spotify.music": "Spotify",
  system_server: "Servidor do sistema",
};

export function processName(
  name: string,
  packageId?: string | null,
  labels?: Record<string, string>,
) {
  if (packageId && labels?.[packageId]) return labels[packageId];
  return (
    appNames[name] ?? (packageId ? appNames[packageId] : undefined) ?? name
  );
}
