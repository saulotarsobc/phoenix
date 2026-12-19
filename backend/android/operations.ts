import { randomUUID } from "node:crypto";
import {
  animationKeys,
  animationScales,
  type AndroidPackage,
  type AnimationKey,
  type Animations,
  type DebloatAction,
} from "../../shared/android";
import { Adb, validateSerial } from "./adb";
import { catalog } from "./catalog";
import { packagePattern, parsePackages } from "./parsers";
import { Store } from "./store";

const animationLabels: Record<AnimationKey, string> = {
  window_animation_scale: "Animação de janelas",
  transition_animation_scale: "Transições entre telas",
  animator_duration_scale: "Duração das animações",
};

const stateCommands = [
  "default-state",
  "enable",
  "disable",
  "disable-user",
  "disable-until-used",
] as const;

function assertPackage(id: unknown): asserts id is string {
  if (typeof id !== "string" || !packagePattern.test(id))
    throw new Error("Pacote Android inválido.");
}

export class Operations {
  private mutation: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly adb: Adb,
    private readonly store: Store,
  ) {}

  private serialize<T>(task: () => Promise<T>) {
    const result = this.mutation.then(task);
    this.mutation = result.catch(() => undefined);
    return result;
  }

  private async user(serial: string) {
    const value = await this.adb.shell(serial, "am get-current-user");
    if (!/^\d+$/.test(value))
      throw new Error(
        "Não foi possível identificar o usuário ativo do Android.",
      );
    return value;
  }

  private async requireOwner(serial: string) {
    if ((await this.user(serial)) !== "0")
      throw new Error(
        "Selecione o usuário principal do Android para continuar.",
      );
  }

  async stop(serial: string, pid: number, packageId: string) {
    assertPackage(packageId);
    if (!Number.isSafeInteger(pid) || pid < 1)
      throw new Error("Processo inválido.");
    return this.serialize(async () => {
      const user = await this.user(serial);
      const output = await this.adb.shell(serial, `ps -p ${pid} -o USER,ARGS`);
      const process = output.split("\n")[1]?.trim().split(/\s+/, 2);
      if (
        !process?.[0].startsWith(`u${user}_a`) ||
        process[1]?.split(":")[0] !== packageId
      ) {
        throw new Error("O processo já encerrou ou pertence a outro perfil.");
      }
      const installed = parsePackages(
        await this.adb.shell(serial, `pm list packages -3 --user ${user}`),
      );
      if (!installed.has(packageId))
        throw new Error(
          "O encerramento está disponível para aplicativos instalados pelo usuário.",
        );
      await this.adb.shell(serial, `am force-stop --user ${user} ${packageId}`);
    });
  }

  async packages(serial: string): Promise<AndroidPackage[]> {
    const [system, installed, disabled, labels] = await Promise.all([
      this.adb
        .shell(serial, "pm list packages -s -u --user 0")
        .then(parsePackages),
      this.adb.shell(serial, "pm list packages --user 0").then(parsePackages),
      this.adb
        .shell(serial, "pm list packages -d --user 0")
        .then(parsePackages),
      this.adb.packageLabels(serial),
    ]);
    return [...new Set([...system, ...installed])]
      .map((id): AndroidPackage => {
        const info = catalog.get(id);
        return {
          id,
          label: labels.get(id) ?? info?.[0] ?? null,
          inCatalog: !!info,
          description: info?.[1] ?? null,
          system: system.has(id),
          state: !installed.has(id)
            ? "removed"
            : disabled.has(id)
              ? "disabled"
              : "active",
        };
      })
      .sort(
        (a, b) =>
          Number(!!b.label) - Number(!!a.label) ||
          (a.label ?? a.id).localeCompare(b.label ?? b.id, "pt-BR"),
      );
  }

  private async packageState(serial: string, packageId: string) {
    const output = await this.adb.shell(serial, `dumpsys package ${packageId}`);
    const line = output.match(
      /^\s*User 0: .*\binstalled=(true|false).*\benabled=([0-4])\b/m,
    );
    if (!line)
      throw new Error(
        "O Android não retornou o estado do pacote para o usuário principal.",
      );
    return { installed: line[1] === "true", enabled: Number(line[2]) };
  }

  async debloat(serial: string, packageId: string, action: DebloatAction) {
    assertPackage(packageId);
    const entry = catalog.get(packageId);
    if (action !== "disable" && action !== "remove" && action !== "uninstall")
      throw new Error("Ação inválida.");
    return this.serialize(async () => {
      await this.requireOwner(serial);
      const system = await this.hasPackage(serial, packageId, "-s -u ");
      if (system && !entry)
        throw new Error(
          "Este pacote de sistema está fora do catálogo de Debloat.",
        );
      if (
        (action === "remove" && !system) ||
        (action === "uninstall" && system)
      )
        throw new Error(
          "O tipo de instalação do app mudou. Atualize a lista e tente novamente.",
        );
      const previous = await this.packageState(serial, packageId);
      if (!previous.installed)
        throw new Error("O app não está instalado para o usuário principal.");
      if (action === "disable" && previous.enabled >= 2)
        throw new Error("O pacote já está desativado.");
      const id = `package:${packageId}`;
      if (action !== "uninstall") {
        const label =
          (await this.adb.packageLabels(serial)).get(packageId) ??
          entry?.[0] ??
          packageId;
        await this.store.update(serial, ({ changes }) => {
          if (!changes.some((change) => change.id === id)) {
            changes.push({
              kind: "package",
              id,
              packageId,
              enabled: previous.enabled,
              system,
              label,
              timestamp: Date.now(),
            });
          }
        });
      }
      const command =
        action === "disable" ? "pm disable-user" : "pm uninstall -k";
      const result = await this.adb.shell(
        serial,
        `${command} --user 0 ${packageId}`,
      );
      const failed =
        action === "disable"
          ? (await this.packageState(serial, packageId)).enabled !== 3
          : await this.hasPackage(serial, packageId);
      if (failed) {
        throw new Error(result || "O Android recusou a alteração do pacote.");
      }
      if (action === "uninstall") {
        await this.store.update(serial, (data) => {
          data.changes = data.changes.filter((change) => change.id !== id);
        });
      }
    });
  }

  private async hasPackage(serial: string, packageId: string, filter = "") {
    const packages = await this.adb.shell(
      serial,
      `pm list packages ${filter}--user 0 ${packageId}`,
    );
    return parsePackages(packages).has(packageId);
  }

  private async getAnimation(serial: string, key: AnimationKey) {
    const result = await this.adb.shell(serial, `settings get global ${key}`);
    if (result === "null") return null;
    if (!/^\d+(?:\.\d+)?$/.test(result) || !Number.isFinite(Number(result))) {
      throw new Error(
        `O Android retornou uma escala inválida para ${animationLabels[key].toLowerCase()}.`,
      );
    }
    return Number(result);
  }

  private async putAnimation(
    serial: string,
    key: AnimationKey,
    value: number | null,
  ) {
    await this.adb.shell(
      serial,
      value === null
        ? `settings delete global ${key}`
        : `settings put global ${key} ${value}`,
    );
    if ((await this.getAnimation(serial, key)) !== value)
      throw new Error(
        `O Android recusou a alteração de ${animationLabels[key].toLowerCase()}.`,
      );
  }

  async animations(serial: string): Promise<Animations> {
    const values = await Promise.all(
      animationKeys.map(async (key) => [
        key,
        await this.getAnimation(serial, key),
      ]),
    );
    return Object.fromEntries(values) as Animations;
  }

  async setAnimations(serial: string, values: Partial<Animations>) {
    if (!values || typeof values !== "object")
      throw new Error("Ajustes inválidos.");
    const entries = Object.entries(values) as [AnimationKey, number][];
    for (const [key, value] of entries) {
      if (
        !animationKeys.includes(key) ||
        !animationScales.some((scale) => scale === value)
      )
        throw new Error("Escala de animação inválida.");
    }
    return this.serialize(async () => {
      await this.requireOwner(serial);
      for (const [key, value] of entries) {
        const previous = await this.getAnimation(serial, key);
        if (previous === value) continue;
        const id = `animation:${key}`;
        await this.store.update(serial, ({ changes }) => {
          if (!changes.some((change) => change.id === id)) {
            changes.push({
              kind: "animation",
              id,
              key,
              previous,
              label: animationLabels[key],
              timestamp: Date.now(),
            });
          }
        });
        await this.putAnimation(serial, key, value);
      }
    });
  }

  async restoreEntries(serial: string) {
    validateSerial(serial);
    const { changes } = await this.store.load(serial);
    return changes.map(({ id, label, timestamp }) => ({
      id,
      label,
      timestamp,
    }));
  }

  async restore(serial: string, id: string) {
    validateSerial(serial);
    return this.serialize(async () => {
      await this.requireOwner(serial);
      const { changes } = await this.store.load(serial);
      const change = changes.find((saved) => saved.id === id);
      if (!change)
        throw new Error(
          "O estado anterior já foi restaurado ou não está salvo.",
        );
      if (change.kind === "animation") {
        if (
          !animationKeys.includes(change.key) ||
          (change.previous !== null &&
            (!Number.isFinite(change.previous) || change.previous < 0))
        ) {
          throw new Error("O ajuste salvo é inválido.");
        }
        await this.putAnimation(serial, change.key, change.previous);
      } else {
        assertPackage(change.packageId);
        const command = stateCommands[change.enabled];
        const system = change.system ?? true;
        if (!command || (system && !catalog.has(change.packageId)))
          throw new Error("O pacote salvo é inválido.");
        if (
          !system &&
          !(await this.hasPackage(serial, change.packageId, "-3 "))
        )
          throw new Error("Reinstale o app para restaurar o estado salvo.");
        const state = await this.packageState(serial, change.packageId);
        if (!state.installed)
          await this.adb.shell(
            serial,
            `cmd package install-existing --user 0 ${change.packageId}`,
          );
        await this.adb.shell(
          serial,
          `pm ${command} --user 0 ${change.packageId}`,
        );
        const restored = await this.packageState(serial, change.packageId);
        if (!restored.installed || restored.enabled !== change.enabled)
          throw new Error("O Android não restaurou o estado do pacote.");
      }
      await this.store.update(serial, (data) => {
        data.changes = data.changes.filter((saved) => saved.id !== id);
      });
    });
  }

  async history(serial: string) {
    validateSerial(serial);
    return (await this.store.load(serial)).captures;
  }

  async capture(serial: string) {
    const { metrics } = await this.adb.snapshot(serial);
    return this.store.update(serial, (data) => {
      data.captures = [{ id: randomUUID(), metrics }, ...data.captures]
        .sort((a, b) => b.metrics.timestamp - a.metrics.timestamp)
        .slice(0, 100);
      return data.captures;
    });
  }
}
