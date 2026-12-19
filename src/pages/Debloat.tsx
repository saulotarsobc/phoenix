import {
  Button,
  Group,
  Pagination,
  Paper,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { ArchiveIcon, MagnifyingGlass } from "@phosphor-icons/react";
import { useCallback, useDeferredValue, useState } from "react";
import type {
  AndroidBridge,
  AndroidPackage,
  DebloatAction,
} from "../../shared/android";
import {
  Confirm,
  Failure,
  Note,
  Status,
  type Confirmation,
} from "../components/Common";
import { useResource } from "../hooks/useResource";
import { processName } from "../format";

const pageSize = 30;
const statuses = {
  active: ["Ativo", "teal"],
  disabled: ["Desativado", "yellow"],
  removed: ["Removido", "gray"],
} as const;

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function Debloat({
  adb,
  serial,
}: {
  adb: AndroidBridge;
  serial: string;
}) {
  const load = useCallback(
    () => Promise.all([adb.packages(serial), adb.restoreEntries(serial)]),
    [adb, serial],
  );
  const { data, error, reload } = useResource(load);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState<string>();
  const search = useDeferredValue(normalizeSearch(query));
  const rows =
    data?.[0].filter(
      (row) =>
        (filter === "all" ||
          (filter === "catalog" && row.label != null) ||
          (filter === "system" && row.system) ||
          (filter === "installed" && !row.system)) &&
        normalizeSearch(
          `${row.id} ${row.label ?? processName(row.id)}`,
        ).includes(search),
    ) ?? [];
  const restoreIds = new Set(data?.[1].map((entry) => entry.id));
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const selectedPage = Math.min(page, totalPages);

  function change(row: AndroidPackage, action: DebloatAction | "restore") {
    const label = row.label ?? processName(row.id);
    const descriptions = {
      disable: [
        "Desativar",
        `${row.id} será desativado para o usuário principal.`,
      ],
      remove: [
        "Remover",
        `${row.id} será removido do usuário principal. O ADB solicitará a preservação dos dados do app.`,
      ],
      uninstall: [
        "Desinstalar",
        `${row.id} será desinstalado do usuário principal. O ADB solicitará a preservação dos dados. Para usar o app novamente, reinstale-o pela fonte original.`,
      ],
      restore: [
        "Restaurar",
        `${row.id} voltará ao estado salvo antes da primeira alteração no Phoenix.`,
      ],
    };
    const [verb, description] = descriptions[action];
    setConfirmation({
      title: `${verb} ${label}`,
      description,
      action: verb,
      color: action === "restore" ? undefined : "red",
      run: async () => {
        try {
          if (action === "restore")
            await adb.restore(serial, `package:${row.id}`);
          else await adb.debloat(serial, row.id, action);
          setMessage(`Estado de ${label} atualizado.`);
        } finally {
          reload();
        }
      },
    });
  }

  return (
    <Stack gap="lg">
      <Group className="page-toolbar">
        <TextInput
          className="search-field"
          aria-label="Buscar pacote"
          placeholder="Buscar por nome ou pacote"
          leftSection={<MagnifyingGlass size={18} />}
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Abrangência dos pacotes"
          placeholder="Pacotes"
          value={filter}
          allowDeselect={false}
          onChange={(value) => {
            if (value) setFilter(value);
            setPage(1);
          }}
          data={[
            { value: "all", label: "Todos os apps" },
            { value: "catalog", label: "Apps opcionais" },
            { value: "system", label: "Pacotes do sistema" },
            { value: "installed", label: "Apps instalados" },
          ]}
        />
      </Group>
      <Note>
        Apps instalados aparecem mesmo fechados. O Phoenix salva o estado
        anterior ao desativar um app ou remover um pacote do sistema pelo
        catálogo.
      </Note>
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
      <Paper className="panel" p="lg">
        <Group justify="space-between" gap="xs" mb="sm">
          <Title order={3}>Apps e pacotes</Title>
          <Text size="sm" className="muted">
            {rows.length} encontrados
          </Text>
        </Group>
        <div className="record-list">
          {rows
            .slice((selectedPage - 1) * pageSize, selectedPage * pageSize)
            .map((row) => {
              const [status, color] = statuses[row.state];
              const label = row.label ?? processName(row.id);
              return (
                <div className="record-row package-row" key={row.id}>
                  <ArchiveIcon size={22} className="row-icon" aria-hidden />
                  <div className="record-copy">
                    <Text fw={650}>{label}</Text>
                    {label !== row.id && (
                      <Text size="xs" className="muted">
                        {row.id}
                      </Text>
                    )}
                    {row.description && (
                      <Text size="sm" mt={4}>
                        {row.description}
                      </Text>
                    )}
                  </div>
                  <Status color={color}>{status}</Status>
                  {(!row.system || row.label) && (
                    <Group gap="xs" className="row-actions">
                      {row.state === "active" && (
                        <Button
                          variant="default"
                          size="xs"
                          onClick={() => change(row, "disable")}
                        >
                          Desativar
                        </Button>
                      )}
                      {row.state !== "removed" && (
                        <Button
                          variant="default"
                          size="xs"
                          c="red"
                          onClick={() =>
                            change(row, row.system ? "remove" : "uninstall")
                          }
                        >
                          {row.system ? "Remover" : "Desinstalar"}
                        </Button>
                      )}
                      {restoreIds.has(`package:${row.id}`) && (
                        <Button
                          variant="default"
                          size="xs"
                          onClick={() => change(row, "restore")}
                        >
                          Restaurar
                        </Button>
                      )}
                    </Group>
                  )}
                </div>
              );
            })}
        </div>
        {!rows.length && (
          <Text className="muted" size="sm" mt="md">
            {data
              ? "Nenhum pacote encontrado."
              : error
                ? "A lista está indisponível."
                : "Consultando pacotes pelo ADB…"}
          </Text>
        )}
        {totalPages > 1 && (
          <Pagination
            total={totalPages}
            value={selectedPage}
            onChange={setPage}
            mt="lg"
          />
        )}
      </Paper>
      {confirmation && (
        <Confirm
          confirmation={confirmation}
          close={() => setConfirmation(null)}
        />
      )}
    </Stack>
  );
}
