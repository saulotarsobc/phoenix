import { useEffect, useReducer, useState } from "react";
import type { Device, Metrics, Snapshot } from "../../shared/android";
import { describeError } from "../format";

const intervals = [3, 5, 10, 30];
const bridge = window.android;

interface Connection {
  devices: Device[];
  serial: string | null;
  snapshot: Snapshot | null;
  trend: Metrics[];
  error: string | null;
  loading: boolean;
}

const initial: Connection = {
  devices: [],
  serial: null,
  snapshot: null,
  trend: [],
  error: null,
  loading: !!bridge,
};

export function useMonitor() {
  const [connection, setConnection] = useState(initial);
  const [historySerial, setHistorySerial] = useState(() =>
    localStorage.getItem("phoenix-last-device"),
  );
  const [preferred, setPreferred] = useState(() =>
    localStorage.getItem("phoenix-device"),
  );
  const [seconds, setSeconds] = useState(() => {
    const saved = Number(localStorage.getItem("phoenix-sampling-seconds"));
    return intervals.includes(saved) ? saved : 3;
  });
  const [live, setLive] = useState(
    () => localStorage.getItem("phoenix-sampling-live") !== "false",
  );
  const [attempt, refresh] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    if (!bridge) return;
    const adb = bridge;
    let disposed = false;
    let timeout: number;
    let first = true;

    async function poll() {
      let devices: Device[] = [];
      let serial: string | null = null;
      try {
        devices = await adb.devices();
        const device = preferred
          ? devices.find((item) => item.serial === preferred)
          : (devices.find((item) => item.state === "device") ?? devices[0]);
        serial = device?.serial ?? null;
        const collect = device?.state === "device" && (live || first);
        setConnection((previous) => {
          if (disposed) return previous;
          const same = device?.state === "device" && previous.serial === serial;
          return {
            devices,
            serial,
            loading: !!collect && (!same || !previous.snapshot),
            error: null,
            snapshot: same ? previous.snapshot : null,
            trend: same ? previous.trend : [],
          };
        });
        if (!collect || !device || disposed) return;
        const snapshot = await adb.snapshot(device.serial);
        if (disposed) return;
        localStorage.setItem("phoenix-last-device", device.serial);
        setHistorySerial(device.serial);
        setConnection((previous) => {
          if (disposed || previous.serial !== device.serial) return previous;
          const newer =
            previous.trend.at(-1)?.timestamp === snapshot.metrics.timestamp
              ? previous.trend
              : [...previous.trend, snapshot.metrics].filter(
                  (sample) =>
                    sample.timestamp > snapshot.metrics.timestamp - 15 * 60_000,
                );
          return { ...previous, snapshot, trend: newer, loading: false };
        });
      } catch (error) {
        if (!disposed)
          setConnection({
            devices,
            serial,
            snapshot: null,
            trend: [],
            error: describeError(error),
            loading: false,
          });
      } finally {
        first = false;
        if (!disposed)
          timeout = window.setTimeout(
            () => void poll(),
            live ? seconds * 1000 : 3000,
          );
      }
    }

    void poll();
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
    };
  }, [preferred, seconds, live, attempt]);

  const select = (serial: string | null) => {
    if (serial) localStorage.setItem("phoenix-device", serial);
    else localStorage.removeItem("phoenix-device");
    setPreferred(serial);
  };
  const updateSeconds = (value: number) => {
    localStorage.setItem("phoenix-sampling-seconds", String(value));
    setSeconds(value);
  };
  const updateLive = (value: boolean) => {
    localStorage.setItem("phoenix-sampling-live", String(value));
    setLive(value);
  };

  const switching = preferred !== null && connection.serial !== preferred;
  const device = switching
    ? undefined
    : connection.devices.find((item) => item.serial === connection.serial);
  return {
    ...connection,
    snapshot: switching ? null : connection.snapshot,
    trend: switching ? [] : connection.trend,
    device,
    connected: !!bridge && device?.state === "device",
    bridge,
    live,
    seconds,
    preferred,
    historySerial,
    select,
    updateLive,
    updateSeconds,
    refresh,
  };
}

export type Monitor = ReturnType<typeof useMonitor>;
