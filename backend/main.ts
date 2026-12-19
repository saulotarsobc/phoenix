import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  type IpcMainInvokeEvent,
} from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AndroidBridge } from "../shared/android";
import { Adb } from "./android/adb";
import { Operations } from "./android/operations";
import { Store } from "./android/store";

const directory = path.dirname(fileURLToPath(import.meta.url));
const renderer = path.resolve(directory, "../frontend/index.html");
const devServer = process.env.VITE_DEV_SERVER_URL;

function createWindow() {
  const window = new BrowserWindow({
    title: "Phoenix",
    icon: path.join(app.getAppPath(), "build", "icon.ico"),
    width: 1460,
    height: 950,
    minWidth: 680,
    minHeight: 560,
    backgroundColor: "#101113",
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#151618", symbolColor: "#e8e8ea", height: 38 },
    webPreferences: {
      preload: path.join(directory, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  if (devServer) void window.loadURL(devServer);
  else void window.loadFile(renderer);
  return window;
}

function registerHandlers(window: BrowserWindow) {
  const resources = app.isPackaged
    ? process.resourcesPath
    : path.join(app.getAppPath(), "resources");
  const adb = new Adb(path.join(resources, "adb", "win", "adb.exe"));
  const store = new Store(path.join(app.getPath("userData"), "android.json"));
  const operations = new Operations(adb, store);
  const bridge: AndroidBridge = {
    devices: () => adb.devices(),
    version: () => adb.version(),
    snapshot: (serial) => adb.snapshot(serial),
    diagnostic: (serial) => adb.diagnostic(serial),
    stop: (...args) => operations.stop(...args),
    packages: (serial) => operations.packages(serial),
    packageLabels: async (serial) =>
      Object.fromEntries(await adb.packageLabels(serial)),
    debloat: (...args) => operations.debloat(...args),
    animations: (serial) => operations.animations(serial),
    setAnimations: (...args) => operations.setAnimations(...args),
    restoreEntries: (serial) => operations.restoreEntries(serial),
    restore: (...args) => operations.restore(...args),
    history: (serial) => operations.history(serial),
    capture: (serial) => operations.capture(serial),
  };

  function handle<K extends keyof AndroidBridge>(key: K) {
    const action = bridge[key] as (
      ...args: Parameters<AndroidBridge[K]>
    ) => ReturnType<AndroidBridge[K]>;
    ipcMain.handle(
      `android:${key}`,
      (event: IpcMainInvokeEvent, ...args: Parameters<AndroidBridge[K]>) => {
        if (
          event.sender !== window.webContents ||
          event.senderFrame !== window.webContents.mainFrame
        ) {
          throw new Error("Origem IPC inválida.");
        }
        return action(...args);
      },
    );
  }

  for (const key of Object.keys(bridge) as (keyof AndroidBridge)[]) handle(key);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const window = createWindow();
    registerHandlers(window);
    app.on("second-instance", () => {
      if (window.isMinimized()) window.restore();
      window.focus();
    });
  });
  app.on("window-all-closed", () => app.quit());
}
