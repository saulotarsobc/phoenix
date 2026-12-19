import { Button, Group, Progress, Text } from "@mantine/core";
import { ClockClockwiseIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import type { UpdateStatus } from "../../types/update";

interface UpdateBannerProps {
  status: UpdateStatus;
}

/**
 * Footer strip showing auto-update progress. `AppLayout` mounts this only
 * once `useUpdateStatus` has something to report, so the "no update yet"
 * case never needs to be represented here.
 */
export function UpdateBanner({ status }: UpdateBannerProps) {
  return (
    <Group h="100%" px="md" gap="sm" wrap="nowrap">
      {status.state === "available" && (
        <>
          <DownloadSimpleIcon size={18} weight="light" />
          <Text size="sm">
            New version {status.version} found, downloading…
          </Text>
        </>
      )}

      {status.state === "downloading" && (
        <>
          <DownloadSimpleIcon size={18} weight="light" />
          <Text size="sm">
            Downloading update… {Math.round(status.percent)}%
          </Text>
          <Progress
            value={status.percent}
            w={160}
            size="sm"
            aria-label="Update download progress"
          />
        </>
      )}

      {status.state === "downloaded" && (
        <>
          <ClockClockwiseIcon size={18} weight="light" />
          <Text size="sm">Version {status.version} is ready to install.</Text>
          <Button
            size="xs"
            onClick={() => window.ipcRenderer.invoke("update:install")}
          >
            Restart and install
          </Button>
        </>
      )}
    </Group>
  );
}
