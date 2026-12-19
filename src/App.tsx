import {
  Group,
  MantineProvider,
  NavLink,
  ScrollArea,
  Text,
  Title,
} from "@mantine/core";
import {
  BroomIcon,
  ClockCounterClockwiseIcon,
  Gear,
  LayoutIcon,
  PulseIcon,
  SlidersHorizontalIcon,
  StackIcon,
} from "@phosphor-icons/react";
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { version } from "../package.json";
import { Empty, Failure, NeedDevice } from "./components/Common";
import { useMonitor, type Monitor } from "./hooks/useMonitor";
import { Debloat } from "./pages/Debloat";
import { Diagnostics } from "./pages/Diagnostics";
import { History } from "./pages/History";
import { Optimizations } from "./pages/Optimizations";
import { Overview } from "./pages/Overview";
import { Processes } from "./pages/Processes";
import { Settings } from "./pages/Settings";
import { cssVariablesResolver, theme } from "./theme";

const pages = [
  { path: "/", label: "Visão geral", icon: LayoutIcon },
  { path: "/diagnostico", label: "Diagnóstico", icon: PulseIcon },
  { path: "/processos", label: "Processos", icon: StackIcon },
  { path: "/otimizacoes", label: "Otimizações", icon: SlidersHorizontalIcon },
  { path: "/debloat", label: "Debloat", icon: BroomIcon },
  { path: "/historico", label: "Histórico", icon: ClockCounterClockwiseIcon },
  { path: "/configuracoes", label: "Configurações", icon: Gear },
];

function PhoenixMark() {
  return (
    <span className="phoenix-mark" aria-hidden>
      {Array.from({ length: 7 }, (_, index) => (
        <i key={index} />
      ))}
    </span>
  );
}

function Sidebar({ path }: { path: string }) {
  return (
    <aside className="sidebar">
      <Link className="sidebar-brand" to="/" aria-label="Phoenix, visão geral">
        <PhoenixMark />
        <strong>Phoenix</strong>
      </Link>
      <nav aria-label="Telas do Phoenix" className="navigation">
        {pages.map(({ path: target, label, icon: Icon }) => (
          <NavLink
            key={target}
            component={Link}
            to={target}
            variant="filled"
            active={path === target}
            aria-current={path === target ? "page" : undefined}
            className="nav-entry"
            label={label}
            leftSection={<Icon size={23} aria-hidden />}
          />
        ))}
      </nav>
      <Text size="xs" className="sidebar-version">
        v{version}
      </Text>
    </aside>
  );
}

function ConnectionStatus({ monitor }: { monitor: Monitor }) {
  const state = monitor.device?.state;
  return (
    <Group
      gap={8}
      wrap="nowrap"
      className="connection-status"
      aria-live="polite"
    >
      <span
        className="connection-dot"
        data-connected={monitor.connected}
        data-waiting={state === "unauthorized"}
        aria-hidden
      />
      <Text size="sm">
        {monitor.connected
          ? "ADB conectado"
          : state === "unauthorized"
            ? "Autorize no Android"
            : monitor.loading
              ? "Procurando dispositivo"
              : state === "offline"
                ? "ADB offline"
                : "ADB desconectado"}
      </Text>
    </Group>
  );
}

function Workspace() {
  const monitor = useMonitor();
  const { pathname } = useLocation();
  const { bridge, connected, device } = monitor;
  const serial = connected ? device?.serial : undefined;
  const historyDevice = device?.serial ?? monitor.historySerial;
  const empty = <NeedDevice monitor={monitor} />;
  return (
    <>
      <header className="titlebar">
        <PhoenixMark />
        <span>Phoenix</span>
      </header>
      <div className="workspace">
        <Sidebar path={pathname} />
        <main className="main">
          <Group justify="space-between" className="page-heading">
            <Title order={1}>
              {pages.find(({ path }) => path === pathname)?.label ?? "Phoenix"}
            </Title>
            <ConnectionStatus monitor={monitor} />
          </Group>
          {monitor.error && (
            <div className="monitor-error">
              <Failure>{monitor.error}</Failure>
            </div>
          )}
          <ScrollArea
            className="page-content"
            key={pathname}
            scrollbars="y"
            type="auto"
            scrollbarSize={8}
            classNames={{ content: "route-content" }}
          >
            <Routes>
              <Route path="/" element={<Overview monitor={monitor} />} />
              <Route
                path="/diagnostico"
                element={
                  bridge && serial ? (
                    <Diagnostics key={serial} adb={bridge} serial={serial} />
                  ) : (
                    empty
                  )
                }
              />
              <Route
                path="/processos"
                element={
                  bridge && serial ? (
                    <Processes
                      key={serial}
                      adb={bridge}
                      serial={serial}
                      snapshot={monitor.snapshot}
                      refresh={monitor.refresh}
                    />
                  ) : (
                    empty
                  )
                }
              />
              <Route
                path="/otimizacoes"
                element={
                  bridge && serial ? (
                    <Optimizations key={serial} adb={bridge} serial={serial} />
                  ) : (
                    empty
                  )
                }
              />
              <Route
                path="/debloat"
                element={
                  bridge && serial ? (
                    <Debloat key={serial} adb={bridge} serial={serial} />
                  ) : (
                    empty
                  )
                }
              />
              <Route
                path="/historico"
                element={
                  bridge && historyDevice ? (
                    <History
                      key={historyDevice}
                      adb={bridge}
                      serial={historyDevice}
                      connected={historyDevice === serial}
                    />
                  ) : (
                    <Empty
                      title="Nenhum dispositivo no histórico"
                      description="Conecte um Android para salvar a primeira captura."
                    />
                  )
                }
              />
              <Route
                path="/configuracoes"
                element={<Settings monitor={monitor} />}
              />
              <Route path="*" element={<Navigate replace to="/" />} />
            </Routes>
          </ScrollArea>
        </main>
      </div>
    </>
  );
}

export default function App() {
  return (
    <MantineProvider
      theme={theme}
      cssVariablesResolver={cssVariablesResolver}
      defaultColorScheme="dark"
    >
      <HashRouter>
        <Workspace />
      </HashRouter>
    </MantineProvider>
  );
}
