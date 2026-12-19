import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const source = join(root, "backend/android/PackageLabels.java");
const manifest = join(root, "backend/android/labels.sha256.json");
const resources = join(root, "resources/adb/win");
const jar = join(resources, "labels.jar");

function hash(data) {
  return createHash("sha256").update(data).digest("hex");
}

function sourceHash() {
  return hash(readFileSync(source, "utf8").replaceAll("\r\n", "\n"));
}

function sdkFile(sdk, folder, pattern, file) {
  const directory = join(sdk, folder);
  const versions = existsSync(directory) ? readdirSync(directory) : [];
  const version = versions
    .filter(
      (name) => pattern.test(name) && existsSync(join(directory, name, file)),
    )
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0];
  if (!version)
    throw new Error(
      `Instale ${folder} no Android SDK em ${sdk} ou ajuste ANDROID_HOME.`,
    );
  return join(directory, version, file);
}

function run(tool, args) {
  const path = process.env.JAVA_HOME
    ? join(process.env.JAVA_HOME, "bin", tool + ".exe")
    : tool;
  try {
    execFileSync(path, args, { stdio: "inherit", windowsHide: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        `Não encontrei ${tool}. Configure o JDK em JAVA_HOME ou no PATH.`,
        { cause: error },
      );
    }
    throw error;
  }
}

function build() {
  const fingerprint = sourceHash();
  if (existsSync(manifest) && existsSync(jar)) {
    const saved = JSON.parse(readFileSync(manifest, "utf8"));
    if (saved.source === fingerprint && saved.jar === hash(readFileSync(jar))) {
      console.log("labels.jar atualizado.");
      return;
    }
  }

  const sdk =
    process.env.ANDROID_HOME ||
    process.env.ANDROID_SDK_ROOT ||
    join(process.env.LOCALAPPDATA, "Android/Sdk");
  const android = sdkFile(
    sdk,
    "platforms",
    /^android-\d+(?:\.\d+)?$/,
    "android.jar",
  );
  const d8 = sdkFile(sdk, "build-tools", /^\d+\.\d+\.\d+$/, "lib/d8.jar");
  mkdirSync(resources, { recursive: true });
  const work = mkdtempSync(join(resources, ".labels-"));
  try {
    const output = join(work, "labels.jar");
    run("javac", [
      "--release",
      "8",
      "-encoding",
      "UTF-8",
      "-classpath",
      android,
      "-d",
      work,
      source,
    ]);
    const classes = readdirSync(work).filter((name) => name.endsWith(".class"));
    run("java", [
      "-cp",
      d8,
      "com.android.tools.r8.D8",
      "--min-api",
      "24",
      "--lib",
      android,
      "--output",
      output,
      ...classes.map((name) => join(work, name)),
    ]);
    if (sourceHash() !== fingerprint)
      throw new Error(
        "O código Java mudou durante a compilação. Execute novamente.",
      );
    const saved = { source: fingerprint, jar: hash(readFileSync(output)) };
    const metadata = join(work, "labels.sha256.json");
    writeFileSync(metadata, JSON.stringify(saved, null, 2) + "\n");
    renameSync(output, jar);
    renameSync(metadata, manifest);
    console.log("labels.jar recompilado.");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

build();
