import { contextBridge, ipcRenderer } from "electron";
import type { AndroidBridge } from "../shared/android";

function call<K extends keyof AndroidBridge>(key: K) {
  return (
    ...args: Parameters<AndroidBridge[K]>
  ): ReturnType<AndroidBridge[K]> =>
    ipcRenderer.invoke(`android:${key}`, ...args) as ReturnType<
      AndroidBridge[K]
    >;
}

const bridge: AndroidBridge = {
  devices: call("devices"),
  version: call("version"),
  snapshot: call("snapshot"),
  diagnostic: call("diagnostic"),
  stop: call("stop"),
  packages: call("packages"),
  packageLabels: call("packageLabels"),
  debloat: call("debloat"),
  animations: call("animations"),
  setAnimations: call("setAnimations"),
  restoreEntries: call("restoreEntries"),
  restore: call("restore"),
  history: call("history"),
  capture: call("capture"),
};

contextBridge.exposeInMainWorld("android", bridge);
