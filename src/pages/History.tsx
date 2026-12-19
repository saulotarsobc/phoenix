import {
  Button,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { Camera } from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import type { AndroidBridge, Metrics } from "../../shared/android";
import { Empty, Failure, Note } from "../components/Common";
import {
  bytesPerGb,
  date,
  describeError,
  number,
  percent,
  usage,
} from "../format";
import { useResource } from "../hooks/useResource";

const measures = [
  { label: "Uso da CPU", getter: (item: Metrics) => item.cpu, unit: "%" },
  {
    label: "Uso de RAM",
    getter: (item: Metrics) => usage(item.ram),
    unit: "%",
  },
  {
    label: "Espaço ocupado",
    getter: (item: Metrics) =>
      item.storage ? item.storage.used / bytesPerGb : null,
    unit: "GB",
  },
  {
    label: "Nível de bateria",
    getter: (item: Metrics) => item.battery?.level ?? null,
    unit: "%",
  },
  {
    label: "Temperatura da bateria",
    getter: (item: Metrics) => item.battery?.temperature ?? null,
    unit: "°C",
  },
];

export function History({
  adb,
  serial,
  connected,
}: {
  adb: AndroidBridge;
  serial: string;
  connected: boolean;
}) {
  const read = useCallback(() => adb.history(serial), [adb, serial]);
  const { data, error, reload } = useResource(read);
  const [beforeId, setBefore] = useState<string | null>(null);
  const [afterId, setAfter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captureError, setCaptureError] = useState<string>();
  const before = data?.find(({ id }) => id === beforeId) ?? data?.[1];
  const after = data?.find(({ id }) => id === afterId) ?? data?.[0];
  const options = (data ?? []).map(({ id, metrics }) => ({
    value: id,
    label: date(metrics.timestamp),
  }));

  async function capture() {
    setBusy(true);
    setCaptureError(undefined);
    try {
      const records = await adb.capture(serial);
      setAfter(records[0]?.id ?? null);
      reload();
    } catch (cause) {
      setCaptureError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap="lg">
      <Group justify="space-between" className="page-toolbar">
        <Text className="muted">
          Salve uma medição antes do ajuste e outra depois para comparar.
        </Text>
        <Button
          className="primary"
          leftSection={<Camera size={20} />}
          disabled={!connected}
          loading={busy}
          onClick={() => void capture()}
        >
          Salvar captura
        </Button>
      </Group>
      {(error || captureError) && <Failure>{captureError ?? error}</Failure>}
      {!options.length ? (
        <Empty
          title={
            data
              ? "Nenhuma captura salva"
              : error
                ? "Histórico indisponível"
                : "Carregando histórico"
          }
        />
      ) : (
        <Paper className="panel" p="lg">
          <Title order={3} mb="md">
            Comparação de desempenho
          </Title>
          <SimpleGrid cols={{ base: 1, xs: 2 }}>
            <Select
              label="Antes"
              placeholder="Escolha uma captura"
              value={before?.id ?? null}
              data={options}
              onChange={setBefore}
              allowDeselect={false}
            />
            <Select
              label="Depois"
              placeholder="Escolha uma captura"
              value={after?.id ?? null}
              data={options}
              onChange={setAfter}
              allowDeselect={false}
            />
          </SimpleGrid>
          {before && after ? (
            <Table mt="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Métrica</Table.Th>
                  <Table.Th>Antes</Table.Th>
                  <Table.Th>Depois</Table.Th>
                  <Table.Th>Diferença</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {measures.map(({ label, getter, unit }) => {
                  const first = getter(before.metrics);
                  const last = getter(after.metrics);
                  const delta =
                    first != null && last != null ? last - first : null;
                  const value = (reading: number | null) =>
                    unit === "%"
                      ? percent(reading, 1)
                      : reading == null
                        ? "—"
                        : `${number(reading, 1)} ${unit}`;
                  return (
                    <Table.Tr key={label}>
                      <Table.Th scope="row">{label}</Table.Th>
                      <Table.Td>{value(first)}</Table.Td>
                      <Table.Td>{value(last)}</Table.Td>
                      <Table.Td>
                        {delta == null
                          ? "—"
                          : `${delta >= 0.05 ? "+" : ""}${number(Math.abs(delta) < 0.05 ? 0 : delta, 1)} ${unit === "%" ? "p.p." : unit}`}
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          ) : (
            <Text size="sm" className="muted" mt="md">
              Salve mais uma captura para comparar as medições.
            </Text>
          )}
        </Paper>
      )}
      <Note>
        Cada captura retrata a atividade do dispositivo naquele instante.
      </Note>
    </Stack>
  );
}
