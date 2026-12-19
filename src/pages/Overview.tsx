import {
  Button,
  Group,
  Paper,
  Progress,
  Select,
  Stat,
  Text,
  Title,
} from "@mantine/core";
import {
  PulseIcon,
  BatteryHigh,
  BatteryCharging,
  Cpu,
  HardDrive,
  Memory,
  ArrowUpRight,
  DeviceMobile,
} from "@phosphor-icons/react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { PerformanceChart } from "../components/PerformanceChart";
import {
  gigabytes,
  number,
  percent,
  processName,
  time,
  usage,
} from "../format";
import type { Monitor } from "../hooks/useMonitor";

function Metric({
  label,
  value,
  detail,
  icon,
  color,
  progress,
  children,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: ReactNode;
  color: string;
  progress?: number | null;
  children?: ReactNode;
}) {
  return (
    <Paper className="panel metric">
      <Stat>
        <Group
          gap={12}
          wrap="nowrap"
          style={{ "--metric-tone": color } as CSSProperties}
          className="metric-heading"
        >
          {icon}
          <Stat.Label>{label}</Stat.Label>
        </Group>
        <Stat.Value
          suffix={
            detail ? <span className="metric-detail">{detail}</span> : undefined
          }
        >
          {value}
        </Stat.Value>
      </Stat>
      {children ?? (
        <Progress
          color={color}
          value={progress ?? 0}
          size={8}
          aria-label={label}
        />
      )}
    </Paper>
  );
}

export function Overview({ monitor }: { monitor: Monitor }) {
  const { snapshot, trend, device, connected, live, loading } = monitor;
  const [range, setRange] = useState("5");
  const metrics = snapshot?.metrics;
  const info = snapshot?.info;
  const battery = metrics?.battery;
  const BatteryIcon = battery?.charging ? BatteryCharging : BatteryHigh;
  const ready = info
    ? [
        info.model,
        info.android && `Android ${info.android}`,
        info.oneUi && `One UI ${info.oneUi}`,
      ].filter(Boolean)
    : [];
  const processes =
    snapshot?.processes
      ?.filter((row) => row.packageId && /^(u\d+_a|system)/.test(row.user))
      .filter(
        (row, index, rows) =>
          rows.findIndex((item) => item.packageId === row.packageId) === index,
      )
      .slice(0, 4) ?? [];

  return (
    <div className="overview">
      <Paper
        component="section"
        className="hero panel"
        data-galaxy={!info || info.model.startsWith("SM-G990")}
      >
        <div className="hero-art" aria-hidden="true" />
        <div className="hero-content">
          <Title order={2}>
            {info?.name ??
              (connected || loading
                ? "Identificando dispositivo…"
                : "Conecte seu Android")}
          </Title>
          {ready.length > 0 ? (
            <ul className="device-details">
              {ready.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          ) : (
            <Text className="hero-description">
              {device?.state === "unauthorized"
                ? "Desbloqueie o aparelho e autorize a depuração USB."
                : connected || loading
                  ? "Aguardando os dados do ADB."
                  : "Monitore o dispositivo pela depuração USB."}
            </Text>
          )}
          {connected ? (
            <Button
              component={Link}
              to="/diagnostico?iniciar=1"
              size="lg"
              leftSection={<PulseIcon size={24} />}
              className="primary"
            >
              Iniciar diagnóstico
            </Button>
          ) : (
            <Button
              component={Link}
              to="/configuracoes"
              size="lg"
              leftSection={<DeviceMobile size={22} />}
              className="primary"
            >
              Configurar conexão
            </Button>
          )}
        </div>
      </Paper>

      <section className="metrics-grid" aria-label="Métricas do dispositivo">
        <Metric
          label="Uso da CPU"
          value={percent(metrics?.cpu)}
          color="var(--metric-cpu)"
          icon={<Cpu size={26} />}
        >
          <PerformanceChart samples={trend} minutes={0.75} compact />
        </Metric>
        <Metric
          label="Memória RAM"
          value={
            metrics?.ram
              ? `${gigabytes(metrics.ram.used)} / ${gigabytes(metrics.ram.total)} GB`
              : "—"
          }
          color="var(--metric-ram)"
          icon={<Memory size={26} />}
          progress={usage(metrics?.ram)}
        />
        <Metric
          label="Armazenamento"
          value={
            metrics?.storage
              ? `${gigabytes(metrics.storage.used, 0)} / ${gigabytes(metrics.storage.total, 0)} GB`
              : "—"
          }
          color="var(--metric-storage)"
          icon={<HardDrive size={26} />}
          progress={usage(metrics?.storage)}
        />
        <Metric
          label="Bateria"
          value={percent(battery?.level)}
          detail={
            battery?.temperature != null
              ? `${number(battery.temperature, 1)} °C`
              : undefined
          }
          color="var(--metric-battery)"
          icon={<BatteryIcon size={27} />}
          progress={battery?.level}
        />
      </section>

      <div className="overview-bottom">
        <Paper component="section" className="panel chart-panel">
          <Group justify="space-between" wrap="nowrap" mb="sm">
            <Title order={3}>Desempenho</Title>
            <Select
              aria-label="Período do gráfico"
              placeholder="Período"
              size="xs"
              w={143}
              allowDeselect={false}
              value={range}
              onChange={(value) => value && setRange(value)}
              data={[
                { value: "1", label: "Último minuto" },
                { value: "5", label: "Últimos 5 min" },
                { value: "15", label: "Últimos 15 min" },
              ]}
            />
          </Group>
          <Group gap="lg" mb={8} className="chart-legend">
            <span>
              <i className="legend-cpu" />
              CPU
            </span>
            <span>
              <i className="legend-ram" />
              RAM
            </span>
          </Group>
          <PerformanceChart samples={trend} minutes={Number(range)} />
          <Text size="xs" className="muted">
            {metrics
              ? `${live ? "Última coleta" : "Coleta pausada"} às ${time(metrics.timestamp, true)}`
              : connected
                ? "Aguardando a primeira amostra"
                : "Aguardando conexão ADB"}
          </Text>
        </Paper>
        <Paper component="section" className="panel top-panel">
          <Group justify="space-between" wrap="nowrap" mb="sm">
            <Title order={3}>Principais processos</Title>
            <Text size="sm" className="muted">
              CPU
            </Text>
          </Group>
          {processes.length ? (
            <ul className="top-processes">
              {processes.map((row) => {
                const name = processName(row.name, row.packageId);
                return (
                  <li key={row.pid}>
                    <span className="process-avatar" aria-hidden>
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="top-process-name" title={row.name}>
                      {name}
                    </span>
                    <strong>{percent(row.cpu, 1)}</strong>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Text size="sm" className="muted top-empty">
              {connected
                ? "Aguardando atividade dos aplicativos."
                : "Os processos aparecem após a conexão."}
            </Text>
          )}
          <Button
            component={Link}
            to="/processos"
            variant="default"
            size="xs"
            mt="auto"
            rightSection={<ArrowUpRight size={15} />}
          >
            Ver processos
          </Button>
        </Paper>
      </div>
    </div>
  );
}
