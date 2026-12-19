import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { DeviceInfo, Diagnostic, Snapshot } from "../../shared/android";
import {
  parseDevices,
  parseMetrics,
  parsePackages,
  parseProcesses,
  readNumber,
} from "./parsers";

const exec = promisify(execFile);
const serialPattern = /^[\w.:[\]%-]{1,250}$/;
const galaxy = /^(SM-G990[A-Z0-9]*)$/i;
const separator = "__PHOENIX_SECTION__";
const labelCommand = [
  "file=$(mktemp /data/local/tmp/phoenix-XXXXXXXX) || exit 1",
  `trap 'rm -f "$file"' EXIT`,
  'base64 -d > "$file" && chmod 400 "$file" && CLASSPATH="$file" app_process / PackageLabels',
].join("; ");

export function validateSerial(serial: unknown): asserts serial is string {
  if (
    typeof serial !== "string" ||
    !serialPattern.test(serial) ||
    serial.startsWith("-")
  ) {
    throw new Error("Identificador ADB inválido.");
  }
}

export class Adb {
  private readonly identities = new Map<string, Promise<DeviceInfo>>();
  private readonly sampling = new Map<string, Promise<Snapshot>>();
  private readonly labels = new Map<
    string,
    { expires: number; request: Promise<Map<string, string>> }
  >();

  constructor(private readonly binary: string) {}

  private async run(args: string[], input?: string) {
    try {
      const running = exec(this.binary, args, {
        windowsHide: true,
        timeout: input ? 30_000 : 12_000,
        maxBuffer: 4 * 1024 * 1024,
        encoding: "utf8",
      });
      if (input) {
        const stream = running.child.stdin;
        stream?.on("error", () => running.child.kill());
        stream?.end(input);
      }
      const { stdout } = await running;
      return stdout.replace(/\r/g, "").trim();
    } catch (cause) {
      const error = cause as NodeJS.ErrnoException & {
        stderr?: string;
        stdout?: string;
        killed?: boolean;
      };
      if (error.code === "ENOENT")
        throw new Error(
          "ADB integrado ausente. Verifique os arquivos do Phoenix.",
          { cause },
        );
      const details = `${error.stderr ?? ""}\n${error.stdout ?? ""}`.trim();
      if (/unauthorized/i.test(details))
        throw new Error("Autorize a depuração USB no Android.", { cause });
      if (/offline|device.*not found|no devices/i.test(details))
        throw new Error("O dispositivo ADB ficou indisponível.", { cause });
      if (error.killed)
        throw new Error("O dispositivo não respondeu ao ADB a tempo.", {
          cause,
        });
      throw new Error(
        details
          .split(/\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(" ") || "Falha ao executar uma operação do ADB.",
        { cause },
      );
    }
  }

  async devices() {
    const devices = parseDevices(await this.run(["devices", "-l"]));
    for (const serial of new Set([
      ...this.identities.keys(),
      ...this.labels.keys(),
    ])) {
      if (
        !devices.some(
          (device) => device.serial === serial && device.state === "device",
        )
      ) {
        this.identities.delete(serial);
        this.labels.delete(serial);
      }
    }
    return devices;
  }

  async version() {
    return (
      (await this.run(["version"])).match(/^Version (.+)$/m)?.[1] ??
      "Disponível"
    );
  }

  shell(serial: string, command: string) {
    validateSerial(serial);
    return this.run(["-s", serial, "shell", "-T", command]);
  }

  packageLabels(serial: string) {
    validateSerial(serial);
    const cached = this.labels.get(serial);
    if (cached && cached.expires > Date.now()) return cached.request;
    const request = this.readLabels(serial).catch(() => {
      // Older Android versions may block app_process. Keep the inventory usable.
      if (this.labels.get(serial)?.request === request)
        this.labels.delete(serial);
      return new Map<string, string>();
    });
    this.labels.set(serial, { expires: Date.now() + 300_000, request });
    return request;
  }

  private async readLabels(serial: string) {
    const jar = await readFile(
      join(dirname(this.binary), "labels.jar"),
      "base64",
    );
    const output = await this.run(
      ["-s", serial, "shell", "-T", labelCommand],
      jar + "\n",
    );
    const json = output.split("\n").find((line) => line.startsWith("{"));
    if (!json) throw new Error("O Android não retornou nomes de aplicativos.");
    const labels = new Map<string, string>();
    for (const [id, label] of Object.entries(JSON.parse(json))) {
      if (typeof label === "string" && label.trim() && label !== id)
        labels.set(id, label.trim());
    }
    return labels;
  }

  private async sections<T extends string>(
    serial: string,
    commands: Record<T, string>,
  ) {
    const entries = Object.entries<string>(commands);
    const results = await this.shell(
      serial,
      entries
        .map(
          ([key, command]) => `printf '\\n${separator}${key}\\n'; ${command}`,
        )
        .join("; ") + "; true",
    );
    return Object.fromEntries(
      results
        .split(new RegExp(`(?:^|\\n)${separator}(?=[a-zA-Z]+\\n)`))
        .slice(1)
        .map((section) => {
          const newline = section.indexOf("\n");
          return [section.slice(0, newline), section.slice(newline + 1).trim()];
        }),
    ) as Record<T, string>;
  }

  private async readIdentity(serial: string): Promise<DeviceInfo> {
    const data = await this.sections(serial, {
      name: "getprop ro.product.marketname",
      vendorName: "getprop ro.product.vendor.marketname",
      model: "getprop ro.product.model",
      android: "getprop ro.build.version.release",
      oneUi: "getprop ro.build.version.oneui",
      manufacturer: "getprop ro.product.manufacturer",
      patch: "getprop ro.build.version.security_patch",
      chipset: "getprop ro.soc.model",
      board: "getprop ro.board.platform",
      build: "getprop ro.build.display.id",
      cores: "getconf _NPROCESSORS_ONLN",
    });
    if (!data.model)
      throw new Error("O Android não retornou o modelo do dispositivo.");
    const oneUi = /^\d{5,}$/.test(data.oneUi) ? Number(data.oneUi) : 0;
    const major = Math.floor(oneUi / 10000);
    const minor = Math.floor(oneUi / 100) % 100;
    const patch = oneUi % 100;
    return {
      name:
        data.name ||
        data.vendorName ||
        (galaxy.test(data.model) ? "Galaxy S21 FE 5G" : data.model),
      model: data.model,
      android: data.android,
      oneUi: major ? `${major}.${minor}${patch ? `.${patch}` : ""}` : null,
      manufacturer: data.manufacturer,
      patch: data.patch,
      chipset: data.chipset || data.board,
      build: data.build,
      cores: readNumber(data.cores, /^(\d+)$/),
    };
  }

  private identity(serial: string) {
    const existing = this.identities.get(serial);
    if (existing) return existing;
    const request = this.readIdentity(serial).catch((error: unknown) => {
      this.identities.delete(serial);
      throw error;
    });
    this.identities.set(serial, request);
    return request;
  }

  snapshot(serial: string): Promise<Snapshot> {
    validateSerial(serial);
    const current = this.sampling.get(serial);
    if (current) return current;
    const collect = async () => {
      const [info, readings] = await Promise.all([
        this.identity(serial),
        this.sections(serial, {
          ram: "head -n 4 /proc/meminfo",
          storage: "df -k /data",
          battery: "dumpsys battery | sed -n '1,/^  technology:/p'",
          uptime: "cat /proc/uptime",
          user: "am get-current-user",
          userApps: "pm list packages -3 --user current",
          top: "top -b -n 1 -m 1500",
        }),
      ]);
      return {
        info,
        metrics: parseMetrics(readings, Date.now()),
        processes: parseProcesses(
          readings.top,
          readings.user,
          parsePackages(readings.userApps),
        ),
      };
    };
    const request = collect().finally(() => this.sampling.delete(serial));
    this.sampling.set(serial, request);
    return request;
  }

  async diagnostic(serial: string): Promise<Diagnostic> {
    const [snapshot, thermal] = await Promise.all([
      this.snapshot(serial),
      this.shell(serial, "dumpsys thermalservice").catch(() => ""),
    ]);
    return {
      snapshot,
      thermal: readNumber(thermal, /^Thermal Status:\s*(\d+)/m),
    };
  }
}
