export interface Device {
  serial: string;
  model: string;
  state: string;
  transport: "USB" | "Wi-Fi" | "Emulador" | "ADB";
}

export interface DeviceInfo {
  name: string;
  model: string;
  android: string;
  oneUi: string | null;
  manufacturer: string;
  patch: string;
  chipset: string;
  build: string;
  cores: number | null;
}

export interface Metrics {
  timestamp: number;
  cpu: number | null;
  ram: { used: number; total: number } | null;
  storage: { used: number; total: number; available: number } | null;
  battery: {
    level: number | null;
    temperature: number | null;
    charging: boolean | null;
    health: number | null;
  } | null;
  uptime: number | null;
}

export interface AndroidProcess {
  pid: number;
  user: string;
  name: string;
  cpu: number;
  memory: string;
  packageId: string | null;
  canStop: boolean;
}

export interface Snapshot {
  info: DeviceInfo;
  metrics: Metrics;
  processes: AndroidProcess[] | null;
}

export interface Diagnostic {
  snapshot: Snapshot;
  thermal: number | null;
}

export const animationKeys = [
  "window_animation_scale",
  "transition_animation_scale",
  "animator_duration_scale",
] as const;
export type AnimationKey = (typeof animationKeys)[number];
export type Animations = Record<AnimationKey, number | null>;
export const animationScales = [0, 0.5, 1, 1.5, 2, 5, 10] as const;

export interface AndroidPackage {
  id: string;
  label: string | null;
  description: string | null;
  system: boolean;
  inCatalog: boolean;
  state: "active" | "disabled" | "removed";
}

export type DebloatAction = "disable" | "remove" | "uninstall";

export interface RestoreEntry {
  id: string;
  label: string;
  timestamp: number;
}

export interface Capture {
  id: string;
  metrics: Metrics;
}

export interface AndroidBridge {
  devices(): Promise<Device[]>;
  version(): Promise<string>;
  snapshot(serial: string): Promise<Snapshot>;
  diagnostic(serial: string): Promise<Diagnostic>;
  stop(serial: string, pid: number, packageId: string): Promise<void>;
  packages(serial: string): Promise<AndroidPackage[]>;
  packageLabels(serial: string): Promise<Record<string, string>>;
  debloat(
    serial: string,
    packageId: string,
    action: DebloatAction,
  ): Promise<void>;
  animations(serial: string): Promise<Animations>;
  setAnimations(serial: string, values: Partial<Animations>): Promise<void>;
  restoreEntries(serial: string): Promise<RestoreEntry[]>;
  restore(serial: string, id: string): Promise<void>;
  history(serial: string): Promise<Capture[]>;
  capture(serial: string): Promise<Capture[]>;
}
