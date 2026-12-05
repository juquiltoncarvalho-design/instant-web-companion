import { describe, expect, it } from "vitest";
import { parsePerson, planPresenceChange, type SensorRow } from "./presence-state";

const rows: SensorRow[] = [
  { room: "sala", occupied: false, person_name: null, source: "manual:Ana" },
  { room: "cozinha", occupied: false, person_name: null, source: "manual" },
];

describe("presença por divisão", () => {
  it("move a pessoa, limpando primeiro a divisão anterior", () => {
    const changes = planPresenceChange(rows, "cozinha", "Ana", true);
    expect(changes).toEqual([
      { room: "sala", occupied: false, person_name: null, source: "manual" },
      { room: "cozinha", occupied: true, person_name: null, source: "manual:Ana" },
    ]);
  });
  it("retira a pessoa ao selecionar novamente a mesma divisão", () => {
    expect(planPresenceChange(rows, "sala", "Ana", true)).toEqual([
      { room: "sala", occupied: false, person_name: null, source: "manual" },
    ]);
  });
  it("alterna a presença sem uma pessoa selecionada", () => {
    expect(planPresenceChange(rows, "cozinha", null, true)).toEqual([
      { room: "cozinha", occupied: true, person_name: null, source: "manual:Alguém" },
    ]);
  });
  it("não permite alterações a visitantes sem controlo", () => {
    expect(planPresenceChange(rows, "cozinha", "Ana", false)).toEqual([]);
  });
  it("reconhece nomes anteriores guardados na origem manual", () => {
    expect(parsePerson({ room: "sala", occupied: false, person_name: null, source: "manual: Ana " })).toBe("Ana");
  });
});
