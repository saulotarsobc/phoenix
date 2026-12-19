import {
  Button,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import {
  PulseIcon,
  BatteryHigh,
  HardDrive,
  Memory,
  Thermometer,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AndroidBridge, Diagnostic } from "../../shared/android";
import { Empty, Failure, Status } from "../components/Common";
import {
  describeError,
  gigabytes,
  percent,
  time,
  uptime,
  usage,
} from "../format";

export function Diagnostics({
  adb,
  serial,
}: {
  adb: AndroidBridge;
  serial: string;
}) {
  const [query] = useSearchParams();
  const [report, setReport] = useState<Diagnostic>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const scan = useCallback(async () => {
    setBusy(true);
    setError(undefined);
    try {
      setReport(await adb.diagnostic(serial));
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }, [adb, serial]);

  useEffect(() => {
    if (query.get("iniciar") === "1") void Promise.resolve().then(scan);
  }, [query, scan]);

  const metrics = report?.snapshot.metrics;
  const info = report?.snapshot.info;
  const taken = metrics && time(metrics.timestamp, true);
  const ram = usage(metrics?.ram);
  const battery = metrics?.battery;
  const thermal = report?.thermal;
  const storage = metrics?.storage;
  const findings = [
    {
      title: "Armazenamento",
      icon: HardDrive,
      warn: !!storage && storage.available / storage.total < 0.1,
      result: storage
        ? `${gigabytes(storage.available)} GB livres na partição de dados.`
        : null,
    },
    {
      title: "Memória RAM",
      icon: Memory,
      warn: ram !== null && ram >= 90,
      result:
        ram === null
          ? null
          : `${percent(ram, 1)} da memória em uso na amostra.`,
    },
    {
      title: "Nível de bateria",
      icon: BatteryHigh,
      warn: battery?.level != null && battery.level <= 15,
      result:
        battery?.level == null
          ? null
          : `${percent(battery.level)} de carga${battery.charging ? ", carregando" : ""}.`,
    },
    {
      title: "Saúde da bateria",
      icon: BatteryHigh,
      warn: [3, 4, 5, 6, 7].includes(battery?.health ?? 0),
      result:
        battery?.health != null
          ? ((
              {
                2: "Boa, segundo o Android.",
                3: "Android sinaliza superaquecimento.",
                4: "Android reporta falha da bateria.",
                5: "Android sinaliza sobretensão.",
                6: "Android reporta uma falha não especificada.",
                7: "Android sinaliza temperatura muito baixa.",
              } as Record<number, string>
            )[battery.health] ?? null)
          : null,
    },
    {
      title: "Estado térmico",
      icon: Thermometer,
      warn: thermal != null && thermal >= 3,
      result:
        thermal == null
          ? null
          : ([
              "Sem limitação térmica.",
              "Limitação térmica leve.",
              "Limitação térmica moderada.",
              "Limitação térmica severa.",
              "Estado térmico crítico.",
              "Emergência térmica.",
              "Estado de desligamento térmico.",
            ][thermal] ?? null),
    },
  ];

  return (
    <Stack gap="lg">
      <Group justify="space-between" className="page-toolbar">
        <Text className="muted">
          {taken
            ? `Varredura realizada às ${taken}`
            : "Verifique os sinais de saúde reportados pelo Android."}
        </Text>
        <Button
          className="primary"
          leftSection={<PulseIcon size={19} />}
          loading={busy}
          onClick={() => void scan()}
        >
          Iniciar diagnóstico
        </Button>
      </Group>
      {error && <Failure>{error}</Failure>}
      {!report ? (
        <Empty
          title={busy ? "Coletando informações" : "Nenhuma varredura realizada"}
          description="A varredura verifica memória, espaço, bateria e o estado térmico."
        />
      ) : (
        <>
          <Paper className="panel" p="lg">
            <Title order={3} mb="md">
              Resultado da varredura
            </Title>
            <div className="record-list">
              {findings.map(({ title, icon: Icon, warn, result }) => (
                <div className="record-row" key={title}>
                  <Icon size={23} className="row-icon" aria-hidden />
                  <div className="record-copy">
                    <Text fw={650}>{title}</Text>
                    <Text size="sm" className="muted">
                      {result ?? "Leitura indisponível pelo ADB."}
                    </Text>
                  </div>
                  <Status color={!result ? "gray" : warn ? "yellow" : "teal"}>
                    {!result ? "Indisponível" : warn ? "Atenção" : "OK"}
                  </Status>
                </div>
              ))}
            </div>
          </Paper>
          {info && metrics && (
            <Paper className="panel" p="lg">
              <Title order={3} mb="md">
                Identificação do dispositivo
              </Title>
              <SimpleGrid
                component="dl"
                cols={{ base: 1, xs: 2, md: 3 }}
                spacing="md"
                m={0}
              >
                {Object.entries({
                  Modelo: info.name,
                  Código: info.model,
                  Fabricante: info.manufacturer,
                  Android: info.android,
                  "One UI": info.oneUi,
                  Chipset: info.chipset,
                  "Núcleos online": info.cores,
                  "Patch de segurança": info.patch,
                  Compilação: info.build,
                  "Tempo ligado": uptime(metrics.uptime),
                }).map(([label, value]) => (
                  <div key={label}>
                    <Text component="dt" size="sm" className="muted">
                      {label}
                    </Text>
                    <Text component="dd" fw={600} m={0}>
                      {value || "—"}
                    </Text>
                  </div>
                ))}
              </SimpleGrid>
            </Paper>
          )}
        </>
      )}
    </Stack>
  );
}
