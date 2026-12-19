import type { AndroidProcess, Device, Metrics } from "../../shared/android";

export const packagePattern = /^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+$/;

export function parseDevices(output: string): Device[] {
  return output.split(/\r?\n/).flatMap((line) => {
    const row = line.match(
      /^(\S+)\s+(device|offline|unauthorized|recovery|sideload|bootloader|authorizing|no permissions|rescue|connecting)(?=\s|$)/,
    );
    if (!row) return [];
    const [, serial, state] = row;
    const model = line.match(/\bmodel:(\S+)/)?.[1];
    const transport = serial.startsWith("emulator-")
      ? "Emulador"
      : serial.includes(":") || serial.endsWith("._adb-tls-connect._tcp")
        ? "Wi-Fi"
        : /^\w+$/.test(serial) || /\busb:/.test(line)
          ? "USB"
          : "ADB";
    return [
      {
        serial,
        state,
        model: model?.replaceAll("_", "-") ?? "Android",
        transport,
      },
    ];
  });
}

export function readNumber(output: string, pattern: RegExp): number | null {
  const match = output.match(pattern);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function parseMetrics(
  output: Record<string, string>,
  timestamp: number,
): Metrics {
  const totalRam = readNumber(output.ram, /^MemTotal:\s+(\d+)/m);
  const availableRam = readNumber(output.ram, /^MemAvailable:\s+(\d+)/m);
  const disk = output.storage.match(
    /^\S+\s+(\d+)\s+(\d+)\s+(\d+)\s+\d+%\s+\//m,
  );

  const batteryLevel = readNumber(output.battery, /^\s*level: (\d+)$/m);
  const batteryScale = readNumber(output.battery, /^\s*scale: (\d+)$/m);
  const temperature = readNumber(output.battery, /^\s*temperature: (-?\d+)$/m);
  const status = readNumber(output.battery, /^\s*status: (\d+)$/m);
  const health = readNumber(output.battery, /^\s*health: (\d+)$/m);

  const topSummary = output.top.match(/^(\d+)%cpu.*?\s+(\d+)%idle/m);
  const capacity = Number(topSummary?.[1]);
  return {
    timestamp,
    cpu:
      capacity > 0
        ? Math.max(
            0,
            Math.min(100, (1 - Number(topSummary?.[2]) / capacity) * 100),
          )
        : null,
    ram:
      totalRam && availableRam !== null
        ? {
            total: totalRam * 1024,
            used: Math.max(0, totalRam - availableRam) * 1024,
          }
        : null,
    storage:
      disk && Number(disk[1]) > 0
        ? {
            total: Number(disk[1]) * 1024,
            used: Number(disk[2]) * 1024,
            available: Number(disk[3]) * 1024,
          }
        : null,
    battery:
      status !== null || batteryLevel !== null || temperature !== null
        ? {
            level:
              batteryLevel !== null && batteryScale
                ? Math.max(
                    0,
                    Math.min(100, (batteryLevel / batteryScale) * 100),
                  )
                : null,
            temperature: temperature === null ? null : temperature / 10,
            charging: status === null || status === 1 ? null : status === 2,
            health,
          }
        : null,
    uptime: readNumber(output.uptime, /^(\d+(?:\.\d+)?)/),
  };
}

export function parseProcesses(
  top: string,
  user: string,
  userApps: Set<string>,
): AndroidProcess[] | null {
  if (!/\bPID\s+USER\b/.test(top)) return null;
  const processes: AndroidProcess[] = [];
  for (const line of top.split(/\r?\n/)) {
    const row = line.match(
      /^\s*(\d+)\s+(\S+)\s+\S+\s+\S+\s+\S+\s+(\S+)\s+\S+\s+\S\s*(\d+(?:\.\d+)?)\s+\d+(?:\.\d+)?\s+\S+\s+(.+)$/,
    );
    if (!row) continue;
    const [, pid, owner, memory, cpu, name] = row;
    if (owner === "shell" && /^top(?:\s|$)/.test(name)) continue;
    const id = name.split(":")[0];
    processes.push({
      pid: Number(pid),
      user: owner,
      memory,
      cpu: Number(cpu),
      name,
      packageId: packagePattern.test(id) ? id : null,
      canStop:
        /^\d+$/.test(user) &&
        owner.startsWith(`u${user}_a`) &&
        userApps.has(id),
    });
  }
  return processes.sort((a, b) => b.cpu - a.cpu);
}

export function parsePackages(output: string): Set<string> {
  return new Set(
    output
      .split(/\r?\n/)
      .filter((line) => line.startsWith("package:"))
      .map((line) => line.slice(8).trim())
      .filter((id) => packagePattern.test(id)),
  );
}
