import assert from "node:assert/strict";
import test from "node:test";
import { crearEstadoPartida } from "../js/estado/estadoPartida.js";
import { crearInstantanea } from "../servidor/partida.js";

test("la instantanea es pequena, independiente y serializable", () => {
  const estado = crearEstadoPartida();
  const puerta = estado.mapa.puertas[0];
  puerta.abierta = false;
  puerta.cierraEnMs = 1200;
  puerta.abreEnMs = 5200;

  const instantanea = crearInstantanea(estado);
  const serializada = JSON.stringify(instantanea);

  assert.equal(typeof serializada, "string");
  assert.ok(serializada.length > 0);
  assert.deepEqual(JSON.parse(serializada), instantanea);
  assert.equal(
    Object.values(instantanea).some((valor) => valor instanceof Set),
    false,
  );
  assert.equal(Object.hasOwn(instantanea, "mapa"), false);
  assert.equal(Object.hasOwn(instantanea, "entradas"), false);
  assert.equal(Object.hasOwn(instantanea, "intervalo"), false);
  assert.equal(Object.hasOwn(instantanea, "esperaSiguienteRonda"), false);
  assert.deepEqual(instantanea.puertas[0], {
    id: puerta.id,
    abierta: false,
    cierraEnMs: 1200,
    abreEnMs: 5200,
  });

  instantanea.jugadores.corredor.nombre = "Copia";
  instantanea.puertas[0].abierta = true;
  assert.notEqual(estado.jugadores.corredor.nombre, "Copia");
  assert.equal(puerta.abierta, false);
});
