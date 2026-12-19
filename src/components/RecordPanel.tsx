import {
  Group,
  Pagination,
  Paper,
  ScrollArea,
  Text,
  Title,
} from "@mantine/core";
import { useLayoutEffect, useRef, type ReactNode } from "react";

interface RecordPanelProps {
  title: string;
  count: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  search?: string;
  filter?: string;
  children: ReactNode;
}

export function RecordPanel({
  title,
  count,
  page,
  pageSize,
  onPageChange,
  search,
  filter,
  children,
}: RecordPanelProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const pages = Math.ceil(count / pageSize);

  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [page, search, filter]);

  return (
    <Paper className="panel record-panel">
      <Group justify="space-between" gap="xs" px="md" py="sm">
        <Title order={3}>{title}</Title>
        <Text size="sm" className="muted">
          {count} {count === 1 ? "resultado" : "resultados"}
        </Text>
      </Group>
      <ScrollArea
        className="record-scroll"
        viewportRef={viewport}
        scrollbars="y"
        type="auto"
        scrollbarSize={8}
        viewportProps={{ tabIndex: 0, role: "region", "aria-label": title }}
      >
        {children}
      </ScrollArea>
      {pages > 1 && (
        <Group
          className="record-footer"
          justify="space-between"
          gap="xs"
          px="md"
          py="sm"
        >
          <Text size="sm" className="muted" aria-live="polite">
            {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, count)} de{" "}
            {count}
          </Text>
          <Pagination
            size="sm"
            total={pages}
            value={page}
            onChange={onPageChange}
            autoContrast
            getItemProps={(number) => ({ "aria-label": "Página " + number })}
            getControlProps={(control) => ({
              "aria-label":
                control === "next" ? "Próxima página" : "Página anterior",
            })}
          />
        </Group>
      )}
    </Paper>
  );
}
