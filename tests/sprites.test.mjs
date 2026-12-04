import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { estadoPartida } from "../js/estado/estadoPartida.js";
import { CONTROLES } from "../js/entrada/controles.js";
import { crearSelectorCuadro } from "../js/interfaz/animacionPersonajes.js";
import { actualizarMovimiento } from "../js/juego/movimiento.js";
import { prepararSiguienteRonda } from "../js/juego/rondas.js";
import {
  guardarEstadoPartida,
  restaurarEstadoPartida,
} from "../js/estado/persistencia.js";

function estadoFresco() {
  const estado = structuredClone(estadoPartida);
  estado.fase = "jugando";
  return estado;
}

for (const rol of ["corredor", "atrapador"]) {
  test(`${rol}: inicio, alternancia, cambio de lado, salto y teclas opuestas`, () => {
    const estado = estadoFresco();
    const seleccionar = crearSelectorCuadro(rol);
    const controles = CONTROLES[rol];
    const inicial = rol === "corredor" ? "der_0" : "izq_0";
    assert.equal(seleccionar(estado), inicial);
    estado.tiempo.transcurridoMs = 1000;
    assert.equal(seleccionar(estado), inicial);

    for (const [direccion, tecla] of [
      ["der", controles.derecha], ["izq", controles.izquierda],
    ]) {
      estado.entradas.teclasPresionadas = new Set([tecla]);
      assert.equal(seleccionar(estado), `${direccion}_1`);
      estado.tiempo.transcurridoMs += 149;
      assert.equal(seleccionar(estado), `${direccion}_1`);
      estado.tiempo.transcurridoMs += 1;
      assert.equal(seleccionar(estado), `${direccion}_2`);
      estado.tiempo.transcurridoMs += 150;
      assert.equal(seleccionar(estado), `${direccion}_1`);

      // Se suelta la tecla aun con velocidad residual de la física.
      estado.jugadores[rol].velocidad.x = 120;
      estado.entradas.teclasPresionadas.clear();
      assert.equal(seleccionar(estado), `${direccion}_0`);
    }

    // Invertir sin soltar debe cambiar de lado de inmediato y comenzar en 1.
    estado.entradas.teclasPresionadas = new Set([controles.derecha]);
    assert.equal(seleccionar(estado), "der_1");
    estado.tiempo.transcurridoMs += 150;
    assert.equal(seleccionar(estado), "der_2");
    estado.entradas.teclasPresionadas = new Set([controles.izquierda]);
    assert.equal(seleccionar(estado), "izq_1");

    estado.jugadores[rol].estaEnSuelo = false;
    estado.jugadores[rol].velocidad.y = -100;
    estado.entradas.teclasPresionadas = new Set([controles.salto]);
    assert.equal(seleccionar(estado), "izq_0");
    estado.entradas.teclasPresionadas.add(controles.derecha);
    assert.equal(seleccionar(estado), "der_1");
    estado.tiempo.transcurridoMs += 150;
    assert.equal(seleccionar(estado), "der_2");
    estado.entradas.teclasPresionadas.add(controles.izquierda);
    assert.equal(seleccionar(estado), "der_0");

    prepararSiguienteRonda(estado);
    assert.equal(seleccionar(estado), inicial);
    estado.fase = "jugando";
    assert.equal(seleccionar(estado), inicial);
  });

  test(`${rol}: anima contra una pared aunque no cambie de posición`, () => {
    const estado = estadoFresco();
    const seleccionar = crearSelectorCuadro(rol);
    estado.entradas.teclasPresionadas.add(CONTROLES[rol].derecha);
    for (let tiempoMs = 0; tiempoMs < 2500; tiempoMs += 16) {
      estado.tiempo.transcurridoMs = tiempoMs;
      actualizarMovimiento(estado, 16);
    }
    const posicion = { ...estado.jugadores[rol].posicion };
    assert.equal(seleccionar(estado), "der_1");
    for (let paso = 0; paso < 10; paso += 1) {
      estado.tiempo.transcurridoMs += 16;
      actualizarMovimiento(estado, 16);
    }
    assert.deepEqual(estado.jugadores[rol].posicion, posicion);
    assert.equal(seleccionar(estado), "der_2");
  });
}

test("los cuatro documentos usan der_0 en todas las imágenes estáticas", () => {
  for (const archivo of ["game.html", "lobby.html", "fin_de_ronda.html", "fin_de_partida.html"]) {
    const html = readFileSync(new URL(`../${archivo}`, import.meta.url), "utf8");
    const rutas = [...html.matchAll(/src="(assets\/players\/[^"]+)"/g)]
      .map((coincidencia) => coincidencia[1]);
    assert.deepEqual(rutas, [
      "assets/players/juan_santamaria_der_0.png",
      "assets/players/filibustero_der_0.png",
    ]);
    assert.doesNotMatch(html, /creeper/);
  }
});

test("restaurar una partida antigua actualiza sprites y cajas conservando los pies", () => {
  const almacen = new Map();
  globalThis.sessionStorage = {
    getItem: (clave) => almacen.get(clave) ?? null,
    setItem: (clave, valor) => almacen.set(clave, valor),
  };
  try {
    const anterior = estadoFresco();
    anterior.jugadores.corredor.apariencia = { imagen: "assets/creeper-azul.jpg" };
    anterior.jugadores.atrapador.apariencia = { imagen: "assets/creeper-verde.jpg" };
    for (const jugador of Object.values(anterior.jugadores)) {
      jugador.ancho = 32;
      jugador.alto = 40;
      jugador.posicionInicial.y = 455;
      jugador.posicion.y = 455;
    }
    guardarEstadoPartida(anterior);
    const destino = estadoFresco();
    assert.equal(restaurarEstadoPartida(destino), true);
    for (const rol of ["corredor", "atrapador"]) {
      const jugador = destino.jugadores[rol];
      const guardado = anterior.jugadores[rol];
      assert.deepEqual(jugador.apariencia, estadoPartida.jugadores[rol].apariencia);
      assert.equal(jugador.ancho, 24);
      assert.equal(jugador.alto, 24);
      assert.equal(jugador.posicion.x + jugador.ancho / 2,
        guardado.posicion.x + guardado.ancho / 2);
      assert.equal(jugador.posicion.y + jugador.alto,
        guardado.posicion.y + guardado.alto);
      assert.deepEqual(jugador.posicionInicial, estadoPartida.jugadores[rol].posicionInicial);
    }
    // Restaurar otra vez el formato actual no debe volver a desplazarlo.
    guardarEstadoPartida(destino);
    const segundaRestauracion = estadoFresco();
    assert.equal(restaurarEstadoPartida(segundaRestauracion), true);
    assert.deepEqual(segundaRestauracion.jugadores, destino.jugadores);
    prepararSiguienteRonda(segundaRestauracion);
    for (const jugador of Object.values(segundaRestauracion.jugadores)) {
      assert.equal(jugador.posicion.y, 471);
    }
  } finally {
    delete globalThis.sessionStorage;
  }
});

test("el renderizador precarga doce PNG y dibuja a 40x40 sobre cajas de 24x24", async () => {
  const cargadas = [];
  const dibujos = [];
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = { documentElement: {} };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
  globalThis.Image = class {
    addEventListener(tipo, atender) { this[tipo] = atender; }
    set src(ruta) {
      this.ruta = ruta;
      const png = readFileSync(new URL(`../${ruta}`, import.meta.url));
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(png.readUInt32BE(16), 32);
      assert.equal(png.readUInt32BE(20), 32);
      cargadas.push(ruta);
      queueMicrotask(() => this.load());
    }
  };
  try {
    const { crearRenderizadorPartida } = await import("../js/interfaz/renderizarPartida.js");
    const contexto = new Proxy({
      drawImage: (...args) => dibujos.push(args),
      createLinearGradient: () => ({ addColorStop() {} }),
    }, { get: (objeto, clave) => objeto[clave] ?? (() => {}) });
    const estado = estadoFresco();
    const renderizar = await crearRenderizadorPartida({
      width: 960, height: 540, getContext: () => contexto,
    }, estado);
    assert.equal(new Set(cargadas).size, 12);
    renderizar();
    assert.equal(dibujos[0][0].ruta, "assets/players/juan_santamaria_der_0.png");
    assert.equal(dibujos[1][0].ruta, "assets/players/filibustero_izq_0.png");
    dibujos.forEach(([, x, y, ancho, alto], indice) => {
      const rol = indice === 0 ? "corredor" : "atrapador";
      const jugador = estado.jugadores[rol];
      assert.equal(jugador.ancho, 24);
      assert.equal(jugador.alto, 24);
      assert.equal(x, jugador.posicion.x - 8);
      assert.equal(y, jugador.posicion.y - 16);
      assert.equal(x + ancho / 2, jugador.posicion.x + jugador.ancho / 2);
      assert.equal(y + alto, jugador.posicion.y + jugador.alto);
      assert.equal(ancho, 40);
      assert.equal(alto, 40);
    });
    assert.equal(contexto.imageSmoothingEnabled, false);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.getComputedStyle;
    delete globalThis.Image;
  }
});
