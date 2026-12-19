import {
  Button,
  CloseButton,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { Cpu, MagnifyingGlass, StopCircle } from "@phosphor-icons/react";
import { useCallback, useDeferredValue, useState } from "react";
import { useResource } from "../hooks/useResource";
import type { AndroidBridge, Snapshot } from "../../shared/android";
import { Confirm, Note, type Confirmation } from "../components/Common";
import { percent, processName } from "../format";
import { RecordPanel } from "../components/RecordPanel";

const pageSize = 40;

export function Processes({
  adb,
  serial,
  snapshot,
  refresh,
}: {
  adb: AndroidBridge;
  serial: string;
  snapshot: Snapshot | null;
  refresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const readLabels = useCallback(
    () => adb.packageLabels(serial),
    [adb, serial],
  );
  const { data: labels } = useResource(readLabels);
  const [filter, setFilter] = useState("apps");
  const [page, setPage] = useState(1);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState<string>();
  const search = useDeferredValue(query.toLowerCase().trim());
  const rows =
    snapshot?.processes?.filter(
      (row) =>
        (filter === "all" ||
          (filter === "apps" ? /^u\d+_a/.test(row.user) : row.canStop)) &&
        `${row.name} ${row.pid} ${processName(row.name, row.packageId, labels)}`
          .toLowerCase()
          .includes(search),
    ) ?? [];
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const selectedPage = Math.min(page, totalPages);

  return (
    <Stack gap="sm" className="records-page">
      <Group className="page-toolbar">
        <TextInput
          className="search-field"
          aria-label="Buscar processo"
          placeholder="Buscar por nome, pacote ou PID"
          leftSection={<MagnifyingGlass size={18} />}
          value={query}
          rightSection={
            query && (
              <CloseButton
                aria-label="Limpar busca"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
              />
            )
          }
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Tipo de processo"
          placeholder="Tipo de processo"
          value={filter}
          allowDeselect={false}
          onChange={(value) => {
            if (value) setFilter(value);
            setPage(1);
          }}
          data={[
            { value: "apps", label: "Aplicativos" },
            { value: "stoppable", label: "Apps do usuário" },
            { value: "all", label: "Todos os processos" },
          ]}
        />
      </Group>
      <Note>
        A CPU por processo tem como base um núcleo e pode passar de 100%.
      </Note>
      {message && (
        <Text size="sm" role="status">
          {message}
        </Text>
      )}
      <RecordPanel
        title="Processos em execução"
        count={rows.length}
        page={selectedPage}
        pageSize={pageSize}
        onPageChange={setPage}
        search={search}
        filter={filter}
      >
        {rows
          .slice((selectedPage - 1) * pageSize, selectedPage * pageSize)
          .map((row) => {
            const label = processName(row.name, row.packageId, labels);
            const packageId = row.packageId;
            return (
              <div className="record-row process-row" key={row.pid}>
                <Cpu size={21} className="row-icon" aria-hidden />
                <div className="record-copy">
                  <Text fw={650}>{label}</Text>
                  <Text size="xs" className="muted">
                    PID {row.pid} · {row.name} · RAM {row.memory}
                  </Text>
                </div>
                <Text className="process-cpu" size="sm" fw={600}>
                  CPU {percent(row.cpu, 1)}
                </Text>
                {row.canStop && packageId && (
                  <Button
                    size="xs"
                    variant="default"
                    color="red"
                    leftSection={<StopCircle size={16} />}
                    onClick={() =>
                      setConfirmation({
                        title: `Encerrar ${label}`,
                        description: `O Android encerrará o app ${packageId} e seus processos em segundo plano.`,
                        action: "Encerrar app",
                        color: "red",
                        run: async () => {
                          await adb.stop(serial, row.pid, packageId);
                          setMessage(`${label} foi encerrado.`);
                          refresh();
                        },
                      })
                    }
                  >
                    Encerrar app
                  </Button>
                )}
              </div>
            );
          })}
        {!rows.length && (
          <Text className="muted" size="sm" m="md">
            {!snapshot
              ? "Aguardando a primeira coleta."
              : snapshot.processes === null
                ? "O Android não forneceu informações dos processos."
                : "Nenhum processo encontrado."}
          </Text>
        )}
      </RecordPanel>
      {confirmation && (
        <Confirm
          confirmation={confirmation}
          close={() => setConfirmation(null)}
        />
      )}
    </Stack>
  );
}
