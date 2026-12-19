import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { AndroidLogo, Info, Plug, WarningCircle } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { describeError } from "../format";
import type { Monitor } from "../hooks/useMonitor";

export function Failure({ children }: { children: ReactNode }) {
  return (
    <Alert
      variant="outline"
      color="red"
      icon={<WarningCircle size={19} />}
      role="alert"
    >
      {children}
    </Alert>
  );
}

export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <Paper className="panel empty-state" p="xl">
      <Plug size={30} className="empty-icon" aria-hidden />
      <Title order={3}>{title}</Title>
      {description && (
        <Text size="sm" className="muted">
          {description}
        </Text>
      )}
      {action}
    </Paper>
  );
}

export function NeedDevice({ monitor }: { monitor: Monitor }) {
  const unauthorized = monitor.device?.state === "unauthorized";
  return (
    <Empty
      title={
        unauthorized
          ? "Autorize o computador"
          : "Conecte um dispositivo Android"
      }
      description={
        unauthorized
          ? "Aceite a solicitação de depuração USB na tela do Android."
          : "Conecte por USB e ative a depuração nas opções do desenvolvedor."
      }
      action={
        <Button
          component={Link}
          to="/configuracoes"
          variant="default"
          leftSection={<AndroidLogo size={18} />}
        >
          Ver conexão ADB
        </Button>
      }
    />
  );
}

export function Status({
  children,
  color,
}: {
  children: ReactNode;
  color: string;
}) {
  return (
    <Badge variant="dot" color={color} radius="sm">
      {children}
    </Badge>
  );
}

export interface Confirmation {
  title: string;
  description: string;
  action: string;
  color?: string;
  run: () => Promise<void>;
}

export function Confirm({
  confirmation,
  close,
}: {
  confirmation: Confirmation | null;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!confirmation) return null;

  async function perform(action: Confirmation) {
    setError(undefined);
    setBusy(true);
    try {
      await action.run();
      close();
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      opened
      onClose={close}
      title={confirmation.title}
      closeOnEscape={!busy}
      closeOnClickOutside={!busy}
      withCloseButton={!busy}
      centered
    >
      <Stack gap="md">
        <Text size="sm">{confirmation.description}</Text>
        {error && <Failure>{error}</Failure>}
        <Group justify="flex-end">
          <Button variant="default" disabled={busy} onClick={close}>
            Cancelar
          </Button>
          <Button
            color={confirmation.color}
            loading={busy}
            onClick={() => void perform(confirmation)}
          >
            {confirmation.action}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <Group gap="xs" wrap="nowrap" align="flex-start" className="muted">
      <Info size={18} className="note-icon" />
      <Text size="sm">{children}</Text>
    </Group>
  );
}
