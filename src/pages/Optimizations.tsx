import {
  Button,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { Gauge, Lightning, SlidersHorizontal } from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import {
  animationKeys,
  animationScales,
  type AndroidBridge,
  type AnimationKey,
  type Animations,
} from "../../shared/android";
import {
  Confirm,
  Failure,
  Note,
  type Confirmation,
} from "../components/Common";
import { useResource } from "../hooks/useResource";

const fields: Record<AnimationKey, string> = {
  window_animation_scale: "Animação de janelas",
  transition_animation_scale: "Transições entre telas",
  animator_duration_scale: "Duração das animações",
};

const profiles = [
  {
    name: "Padrão",
    speed: 1,
    description: "Escalas de animação em 1×.",
    icon: Gauge,
  },
  {
    name: "Ágil",
    speed: 0.5,
    description: "Escalas de animação em 0,5×.",
    icon: Lightning,
  },
  {
    name: "Sem animações",
    speed: 0,
    description: "Escalas de animação em 0×.",
    icon: SlidersHorizontal,
  },
];

export function Optimizations({
  adb,
  serial,
}: {
  adb: AndroidBridge;
  serial: string;
}) {
  const read = useCallback(() => adb.animations(serial), [adb, serial]);
  const { data, error, reload } = useResource(read);
  const [draft, setDraft] = useState<Partial<Animations>>({});
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState<string>();
  const options = animationScales.map((value) => ({
    value: String(value),
    label: `${value.toLocaleString("pt-BR")}×`,
  }));
  const dirty = Object.keys(draft).length > 0;

  function apply(
    values: Partial<Animations>,
    title: string,
    description: string,
  ) {
    setConfirmation({
      title,
      description,
      action: "Aplicar ajustes",
      run: async () => {
        try {
          await adb.setAnimations(serial, values);
          setDraft({});
          setMessage("Escalas de animação atualizadas.");
        } finally {
          reload();
        }
      },
    });
  }

  return (
    <Stack gap="lg">
      <Note>
        Altere a duração das animações para ajustar a sensação de resposta. O
        estado anterior fica disponível em Configurações.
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
      <section>
        <Title order={3} mb="sm">
          Perfis
        </Title>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          {profiles.map(({ name, speed, description, icon: Icon }) => {
            const active =
              !!data && animationKeys.every((key) => data[key] === speed);
            return (
              <Paper key={name} className="panel profile-card" p="lg">
                <Icon size={27} className="row-icon" aria-hidden />
                <Title order={4}>{name}</Title>
                <Text size="sm" className="muted">
                  {description}
                </Text>
                <Button
                  variant="default"
                  size="xs"
                  disabled={!data || active}
                  onClick={() =>
                    apply(
                      Object.fromEntries(
                        animationKeys.map((key) => [key, speed]),
                      ),
                      `Aplicar perfil ${name}`,
                      description,
                    )
                  }
                >
                  {active ? "Perfil atual" : "Aplicar perfil"}
                </Button>
              </Paper>
            );
          })}
        </SimpleGrid>
      </section>
      <Paper className="panel" p="lg">
        <Title order={3} mb="md">
          Ajustes individuais
        </Title>
        <div className="record-list">
          {animationKeys.map((key) => {
            const current = data?.[key];
            const value = draft[key] ?? current;
            const choices =
              value != null && !animationScales.some((scale) => scale === value)
                ? [
                    ...options,
                    {
                      value: String(value),
                      label: `${value}×`,
                      disabled: true,
                    },
                  ]
                : options;
            return (
              <div className="record-row" key={key}>
                <Text className="record-copy" fw={600}>
                  {fields[key]}
                </Text>
                <Select
                  w={145}
                  aria-label={fields[key]}
                  placeholder={data ? "Padrão do Android" : "Consultando…"}
                  value={value == null ? null : String(value)}
                  data={choices}
                  disabled={!data}
                  allowDeselect={false}
                  onChange={(selected) => {
                    if (selected == null) return;
                    setDraft((previous) => {
                      const next = { ...previous };
                      if (Number(selected) === current) delete next[key];
                      else next[key] = Number(selected);
                      return next;
                    });
                  }}
                />
              </div>
            );
          })}
        </div>
        <Group justify="flex-end" mt="md">
          {dirty && (
            <Button variant="default" onClick={() => setDraft({})}>
              Descartar
            </Button>
          )}
          <Button
            className="primary"
            disabled={!data || !dirty}
            onClick={() =>
              apply(
                draft,
                "Aplicar escalas",
                "As escalas selecionadas serão salvas no Android.",
              )
            }
          >
            Aplicar ajustes
          </Button>
        </Group>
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
