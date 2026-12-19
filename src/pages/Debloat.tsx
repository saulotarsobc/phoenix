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
import type { AndroidBridge, AndroidPackage } from "../../shared/android";
import {
  Confirm,
  Failure,
  Note,
  Status,
  type Confirmation,
} from "../components/Common";
import { useResource } from "../hooks/useResource";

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
  const [filter, setFilter] = useState("catalog");
  const [page, setPage] = useState(1);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState<string>();
  const search = useDeferredValue(normalizeSearch(query));
  const rows =
    data?.[0].filter(
      (row) =>
        (filter === "all" || row.label) &&
        normalizeSearch(`${row.id} ${row.label ?? ""}`).includes(search),
    ) ?? [];
  const restoreIds = new Set(data?.[1].map((entry) => entry.id));
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const selectedPage = Math.min(page, totalPages);

  function change(
    row: AndroidPackage,
    action: "disable" | "remove" | "restore",
  ) {
    const label = row.label ?? row.id;
    const verb =
      action === "disable"
        ? "Desativar"
        : action === "remove"
          ? "Remover"
          : "Restaurar";
    const description =
      action === "disable"
        ? `${row.id} será desativado para o usuário principal.`
        : action === "remove"
          ? `${row.id} será removido do usuário principal. O ADB solicitará a preservação dos dados do app.`
          : `${row.id} voltará ao estado salvo antes da primeira alteração no Phoenix.`;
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
            { value: "catalog", label: "Apps opcionais" },
            { value: "all", label: "Pacotes do sistema" },
          ]}
        />
      </Group>
      <Note>
        Os botões de desativar e remover aparecem nos apps opcionais do
        catálogo. O Phoenix salva o estado anterior de cada pacote alterado.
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
          <Title order={3}>Pacotes do sistema</Title>
          <Text size="sm" className="muted">
            {rows.length} encontrados
          </Text>
        </Group>
        <div className="record-list">
          {rows
            .slice((selectedPage - 1) * pageSize, selectedPage * pageSize)
            .map((row) => {
              const [status, color] = statuses[row.state];
              return (
                <div className="record-row package-row" key={row.id}>
                  <ArchiveIcon size={22} className="row-icon" aria-hidden />
                  <div className="record-copy">
                    <Text fw={650}>{row.label ?? row.id}</Text>
                    {row.label && (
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
                  {row.label && (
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
                          onClick={() => change(row, "remove")}
                        >
                          Remover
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
