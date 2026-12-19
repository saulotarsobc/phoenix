import {
  Button,
  Group,
  Paper,
  Select,
  Stack,
  Switch,
  Text,
  Title,
  useMantineColorScheme,
} from "@mantine/core";
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Usb,
} from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import type { AndroidBridge } from "../../shared/android";
import {
  Confirm,
  Failure,
  Note,
  Status,
  type Confirmation,
} from "../components/Common";
import { date } from "../format";
import type { Monitor } from "../hooks/useMonitor";
import { useResource } from "../hooks/useResource";

function Restoration({ adb, serial }: { adb: AndroidBridge; serial: string }) {
  const read = useCallback(() => adb.restoreEntries(serial), [adb, serial]);
  const { data, error, reload } = useResource(read);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState<string>();
  return (
    <>
      {error && (
        <Failure>
          {error}{" "}
          <Button variant="default" size="xs" ml="sm" onClick={reload}>
            Tentar novamente
          </Button>
        </Failure>
      )}
      {message && (
        <Text size="sm" role="status">
          {message}
        </Text>
      )}
      {!data?.length ? (
        <Text size="sm" className="muted">
          {error
            ? "Restauração indisponível."
            : data
              ? "Nenhuma alteração salva para este dispositivo."
              : "Carregando alterações…"}
        </Text>
      ) : (
        <div className="record-list">
          {data.map((entry) => (
            <div className="record-row" key={entry.id}>
              <ArrowCounterClockwise
                size={22}
                className="row-icon"
                aria-hidden
              />
              <div className="record-copy">
                <Text fw={650}>{entry.label}</Text>
                <Text size="xs" className="muted">
                  Estado salvo em {date(entry.timestamp)}
                </Text>
              </div>
              <Button
                variant="default"
                size="xs"
                onClick={() =>
                  setConfirmation({
                    title: `Restaurar ${entry.label}`,
                    description:
                      "O Phoenix aplicará o estado salvo antes da primeira alteração deste item.",
                    action: "Restaurar",
                    run: async () => {
                      await adb.restore(serial, entry.id);
                      setMessage(`${entry.label} restaurado.`);
                      reload();
                    },
                  })
                }
              >
                Restaurar
              </Button>
            </div>
          ))}
        </div>
      )}
      {confirmation && (
        <Confirm
          confirmation={confirmation}
          close={() => setConfirmation(null)}
        />
      )}
    </>
  );
}

export function Settings({ monitor }: { monitor: Monitor }) {
  const { setColorScheme, colorScheme } = useMantineColorScheme();
  const { bridge, device, snapshot, devices, connected } = monitor;
  const readVersion = useCallback(
    () => bridge?.version() ?? Promise.resolve("Disponível no Windows"),
    [bridge],
  );
  const version = useResource(readVersion);
  const options = devices.map((item) => ({
    value: item.serial,
    label: `${item.model} · ${item.transport} · ${item.serial}`,
  }));

  return (
    <Stack gap="lg">
      <Paper className="panel" p="lg">
        <Group justify="space-between" mb="md">
          <Title order={3}>Conexão ADB</Title>
          <Button
            leftSection={<ArrowClockwise size={18} />}
            variant="default"
            onClick={() => {
              monitor.refresh();
              version.reload();
            }}
          >
            Buscar dispositivos
          </Button>
        </Group>
        <Stack gap="md">
          <Group gap="sm">
            <Usb size={22} className="row-icon" aria-hidden />
            <Text fw={600}>ADB integrado</Text>
            <Text size="sm" className="muted">
              {version.data ??
                (version.error ? "Indisponível" : "Consultando…")}
            </Text>
          </Group>
          {version.error && <Failure>{version.error}</Failure>}
          <Select
            label="Dispositivo monitorado"
            placeholder="Nenhum dispositivo detectado"
            data={options}
            value={device?.serial ?? null}
            disabled={!options.length}
            onChange={monitor.select}
            maw={470}
          />
          {device && (
            <Group gap="sm">
              <Status color={connected ? "teal" : "yellow"}>
                {connected
                  ? "Autorizado"
                  : device.state === "unauthorized"
                    ? "Aguardando autorização"
                    : "Indisponível"}
              </Status>
              <Text size="sm">
                {snapshot?.info.name ?? device.model} · {device.transport}
              </Text>
            </Group>
          )}
          {monitor.preferred && !device && options.length > 0 && (
            <Button
              variant="default"
              w="fit-content"
              onClick={() => monitor.select(null)}
            >
              Usar dispositivo disponível
            </Button>
          )}
          {!bridge ? (
            <Note>Abra o Phoenix no Electron para acessar o ADB.</Note>
          ) : (
            !connected && (
              <Note>
                Conecte o Android via USB, ative a depuração nas opções do
                desenvolvedor e aceite a autorização no dispositivo.
              </Note>
            )
          )}
        </Stack>
      </Paper>
      <Paper className="panel" p="lg">
        <Title order={3} mb="md">
          Preferências
        </Title>
        <Stack gap="md">
          <Switch
            label="Coleta em tempo real"
            checked={monitor.live}
            onChange={(event) =>
              monitor.updateLive(event.currentTarget.checked)
            }
          />
          <Group align="flex-end">
            <Select
              label="Intervalo da coleta"
              placeholder="Intervalo"
              data={[3, 5, 10, 30].map((value) => ({
                value: String(value),
                label: `${value} segundos`,
              }))}
              value={String(monitor.seconds)}
              allowDeselect={false}
              disabled={!monitor.live}
              onChange={(value) => {
                if (value) monitor.updateSeconds(Number(value));
              }}
            />
            <Select
              label="Aparência"
              placeholder="Aparência"
              data={[
                { value: "dark", label: "Escura" },
                { value: "light", label: "Clara" },
                { value: "auto", label: "Sistema" },
              ]}
              value={colorScheme}
              allowDeselect={false}
              onChange={(value) => {
                if (value === "dark" || value === "light" || value === "auto")
                  setColorScheme(value);
              }}
            />
          </Group>
        </Stack>
      </Paper>
      <Paper className="panel" p="lg">
        <Title order={3} mb="md">
          Restauração
        </Title>
        {bridge && connected && device ? (
          <Restoration
            key={device.serial}
            adb={bridge}
            serial={device.serial}
          />
        ) : (
          <Text size="sm" className="muted">
            Conecte o dispositivo para restaurar alterações feitas por meio do
            Phoenix.
          </Text>
        )}
      </Paper>
    </Stack>
  );
}
