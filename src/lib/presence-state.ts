export type SensorRow = {
  room: string;
  occupied: boolean;
  source: string;
  person_name: string | null;
};

export function parsePerson(row: SensorRow): string | null {
  if (!row.occupied) return null;
  const name = row.person_name?.trim();
  if (name) return name;
  return row.source.startsWith("manual:") ? row.source.slice(7).trim() || null : null;
}

export function sourceFor(person: string | null): string {
  return person ? `manual:${person}` : "manual";
}

export function planPresenceChange(
  rows: SensorRow[], room: string, selected: string | null, canControl: boolean,
): SensorRow[] {
  if (!canControl) return [];
  const current = rows.find((row) => row.room === room);
  if (!current) return [];
  const clear = (row: SensorRow): SensorRow => ({ ...row, occupied: false, source: "manual", person_name: null });
  if (!selected) {
    return [{ ...current, occupied: !current.occupied, source: "manual", person_name: null }];
  }
  if (parsePerson(current) === selected) return [clear(current)];
  return [
    ...rows.filter((row) => row.room !== room && parsePerson(row) === selected).map(clear),
    { ...current, occupied: true, source: sourceFor(selected), person_name: selected },
  ];
}