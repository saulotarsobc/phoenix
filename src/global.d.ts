import type { AndroidBridge } from "../shared/android";

declare global {
  interface Window {
    android?: AndroidBridge;
  }
}

export {};
