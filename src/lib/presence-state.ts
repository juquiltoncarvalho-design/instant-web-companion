export type SensorRow = {
  room: string;
  occupied: boolean;
  source: string;
  person_name: string | null;
};

const MANUAL_PREFIX = "manual:";

export function parsePerson(row: SensorRow): string | null {
  const source = (row.source ?? "").trim();
  if (source.startsWith(MANUAL_PREFIX)) {
    const name = source.slice(MANUAL_PREFIX.length).trim();
    return name || null;
  }
  // Compatibilidade com registos antigos que só tinham person_name/occupied
  if (row.occupied) {
    const legacy = row.person_name?.trim();
    if (legacy) return legacy;
  }
  return null;
}

export function sourceFor(person: string | null): string {
  return person ? `${MANUAL_PREFIX}${person}` : "manual";
}

/**
 * Calcula as alterações a gravar em `presence_sensors`.
 *
 * A presença é guardada apenas no campo `source` (`manual` = vazio,
 * `manual:Nome` = pessoa presente). Não tocamos em `occupied`/`person_name`
 * para evitar o gatilho de auditoria que está desatualizado na base ao vivo.
 */
export function planPresenceChange(
  rows: SensorRow[],
  room: string,
  selected: string | null,
  canControl: boolean,
): SensorRow[] {
  if (!canControl) return [];
  const current = rows.find((row) => row.room === room);
  if (!current) return [];

  const clear = (row: SensorRow): SensorRow => ({ ...row, source: "manual", occupied: false });

  if (!selected) {
    return [
      parsePerson(current)
        ? clear(current)
        : { ...current, source: sourceFor("Alguém"), occupied: true },
    ];
  }

  if (parsePerson(current) === selected) return [clear(current)];

  return [
    ...rows
      .filter((row) => row.room !== room && parsePerson(row) === selected)
      .map(clear),
    { ...current, source: sourceFor(selected), occupied: true },
  ];
}
