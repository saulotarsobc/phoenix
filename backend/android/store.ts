import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { AnimationKey, Capture, RestoreEntry } from "../../shared/android";

export type Change = RestoreEntry &
  (
    | { kind: "animation"; key: AnimationKey; previous: number | null }
    | { kind: "package"; packageId: string; enabled: number; system?: boolean }
  );

interface DeviceData {
  changes: Change[];
  captures: Capture[];
}

export class Store {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: string) {}

  private async read() {
    try {
      return new Map<string, DeviceData>(
        JSON.parse(await readFile(this.file, "utf8")),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return new Map<string, DeviceData>();
      throw new Error("Não foi possível ler o histórico local do Phoenix.", {
        cause: error,
      });
    }
  }

  async load(serial: string): Promise<DeviceData> {
    await this.queue;
    return (await this.read()).get(serial) ?? { changes: [], captures: [] };
  }

  update<T>(serial: string, change: (data: DeviceData) => T): Promise<T> {
    const operation = this.queue.then(async () => {
      const devices = await this.read();
      const data = devices.get(serial) ?? { changes: [], captures: [] };
      const result = change(data);
      devices.set(serial, data);
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(`${this.file}.tmp`, JSON.stringify([...devices]), {
        mode: 0o600,
      });
      await rename(`${this.file}.tmp`, this.file);
      return result;
    });
    this.queue = operation.catch(() => undefined);
    return operation;
  }
}
