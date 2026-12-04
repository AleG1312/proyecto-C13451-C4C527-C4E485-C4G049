// Suite de verificación del mapa, la física y el movimiento (tareas 1-4 del task.md).
// Se corre con: npm test  (o `node tests/juego.test.mjs`).
// Simula el ciclo de juego frame a frame sobre los módulos reales del repo.

import { construirMapa, obtenerPosicionesIniciales } from "../js/juego/mapa.js";
import { estadoPartida } from "../js/estado/estadoPartida.js";
import { actualizarMovimiento } from "../js/juego/movimiento.js";
import { actualizarDash } from "../js/juego/dash.js";
import { actualizarDisparo } from "../js/juego/disparo.js";
import { actualizarPuertas } from "../js/juego/puertas.js";
import {
  chocaConObstaculo,
  obtenerObstaculos,
  obtenerRectangulo,
} from "../js/juego/colisiones.js";
import {
  evaluarFinDeRonda,
  prepararSiguienteRonda,
} from "../js/juego/rondas.js";

let fallos = 0;
let total = 0;

function comprobar(nombre, condicion, detalle = "") {
  total += 1;
  if (condicion) {
    console.log(`OK    ${nombre}`);
  } else {
    fallos += 1;
    console.log(`FALLO ${nombre} ${detalle}`);
  }
}

function estadoFresco() {
  const copia = structuredClone(estadoPartida);
  copia.entradas.teclasPresionadas = new Set();
  copia.entradas.saltosSolicitados = { corredor: null, atrapador: null };
  copia.entradas.disparoSolicitado = false;
  return copia;
}

// Simula el ciclo como en main.js: puertas, dash, disparo y movimiento.
function simular(estado, msTotales, teclas = [], conDash = false) {
  estado.entradas.teclasPresionadas = new Set(teclas);
  for (let t = 16; t <= msTotales; t += 16) {
    estado.tiempo.transcurridoMs = t;
    actualizarPuertas(estado, t);
    if (conDash) {
      actualizarDash(estado, t, 16);
    }
    actualizarDisparo(estado, t);
    actualizarMovimiento(estado, 16);
  }
}

// --- 1. Mapa y estado inicial ---
{
  const mapa = construirMapa(960, 540);
  comprobar("mapa de 960x540", mapa.ancho === 960 && mapa.alto === 540);
  comprobar("41 paredes, 8 plataformas y 7 puertas del layout",
    mapa.paredes.length === 41 && mapa.plataformas.length === 8 &&
    mapa.puertas.length === 7,
    `${mapa.paredes.length}/${mapa.plataformas.length}/${mapa.puertas.length}`);
  comprobar("las puertas empiezan cerradas",
    mapa.puertas.every((p) => p.abierta === false && p.cierraEnMs === null));

  const pos = obtenerPosicionesIniciales(mapa, 24);
  comprobar("posiciones iniciales (160,471) y (680,471)",
    pos.corredor.x === 160 && pos.corredor.y === 471 &&
    pos.atrapador.x === 680 && pos.atrapador.y === 471);
  for (const rol of ["corredor", "atrapador"]) {
    const j = estadoPartida.jugadores[rol];
    comprobar(`caja de colisión de ${rol} de 24x24`, j.ancho === 24 && j.alto === 24);
    comprobar(`posición inicial de ${rol} sin colisión`,
      !chocaConObstaculo(obtenerRectangulo(j), estadoPartida.mapa));
  }
  comprobar("los obstáculos sólidos son paredes y puertas cerradas (48)",
    obtenerObstaculos(estadoPartida.mapa).length === 48,
    `obstáculos=${obtenerObstaculos(estadoPartida.mapa).length}`);
  comprobar("sin incluir puertas son solo las 41 paredes",
    obtenerObstaculos(estadoPartida.mapa, false).length === 41);
}

// --- 2. Límites y colisiones con paredes ---
{
  const e = estadoFresco();
  simular(e, 1000);
  comprobar("quieto se apoya en el piso (y=471)",
    e.jugadores.corredor.posicion.y === 471 && e.jugadores.corredor.estaEnSuelo);

  const e2 = estadoFresco();
  simular(e2, 1500, ["KeyA"]);
  comprobar("límite izquierdo: no atraviesa la pared (x=120)",
    e2.jugadores.corredor.posicion.x === 120, `x=${e2.jugadores.corredor.posicion.x}`);

  const e3 = estadoFresco();
  simular(e3, 2000, ["KeyD"]);
  comprobar("límite derecho del corredor: cruza la puerta y frena en pared (x=496)",
    e3.jugadores.corredor.posicion.x === 496, `x=${e3.jugadores.corredor.posicion.x}`);

  const e4 = estadoFresco();
  simular(e4, 2000, ["ArrowRight"]);
  comprobar("límite derecho del atrapador (x=896)",
    e4.jugadores.atrapador.posicion.x === 896, `x=${e4.jugadores.atrapador.posicion.x}`);

  const e5 = estadoFresco();
  const c = e5.jugadores.corredor;
  c.posicion = { x: 250, y: 150 };
  c.estaEnSuelo = false;
  simular(e5, 1500);
  comprobar("se apoya encima de una pared interior (y=246)",
    c.posicion.y === 246 && c.estaEnSuelo, `y=${c.posicion.y}`);
}

// --- 3. Controles simultáneos de ambos jugadores ---
{
  const e = estadoFresco();
  simular(e, 1000, ["KeyD", "ArrowLeft"]);
  comprobar("ambos jugadores se mueven a la vez",
    e.jugadores.corredor.posicion.x > 160 && e.jugadores.atrapador.posicion.x < 680,
    `corredor=${e.jugadores.corredor.posicion.x} atrapador=${e.jugadores.atrapador.posicion.x}`);
}

// --- 4. Salto, coyote time y jump buffering (ventana compartida de 50ms) ---
{
  const e = estadoFresco();
  simular(e, 300);
  e.entradas.saltosSolicitados.corredor = e.tiempo.transcurridoMs;
  let yMin = Infinity;
  let saltosExtras = 0;
  for (let t = 316; t <= 1400; t += 16) {
    e.tiempo.transcurridoMs = t;
    e.entradas.saltosSolicitados.corredor = t; // intento en cada frame (peor caso)
    const antes = e.jugadores.corredor.velocidad.y;
    const enSueloAntes = e.jugadores.corredor.estaEnSuelo;
    actualizarMovimiento(e, 16);
    const c = e.jugadores.corredor;
    if (!enSueloAntes && antes >= 0 && c.velocidad.y < 0) { saltosExtras += 1; }
    yMin = Math.min(yMin, c.posicion.y);
    if (c.estaEnSuelo && t > 400) { break; }
  }
  comprobar("salto normal: sube ~100px y aterriza de nuevo",
    yMin >= 364 && yMin <= 376 && e.jugadores.corredor.posicion.y === 471, `yMin=${yMin}`);
  comprobar("no hay doble salto en el apex", saltosExtras === 0, `extras=${saltosExtras}`);
}
{
  // Coyote: apoyado en plataforma (fila 9 col 8), sale del borde y salta dentro de 50ms.
  const e = estadoFresco();
  const c = e.jugadores.corredor;
  c.posicion = { x: 330, y: 381 };
  c.estaEnSuelo = true;
  for (let t = 16; t <= 300; t += 16) { e.tiempo.transcurridoMs = t; actualizarMovimiento(e, 16); }
  e.entradas.teclasPresionadas = new Set(["KeyA"]);
  let salioEn = null;
  let salto = false;
  for (let t = 316; t <= 900; t += 16) {
    e.tiempo.transcurridoMs = t;
    if (salioEn === null && !c.estaEnSuelo) { salioEn = t; }
    if (salioEn !== null && t - salioEn <= 50 && !salto) {
      e.entradas.saltosSolicitados.corredor = t;
    }
    actualizarMovimiento(e, 16);
    if (c.velocidad.y < 0) { salto = true; break; }
  }
  comprobar("coyote time: salta dentro de 50ms de caer del borde", salto, `salioEn=${salioEn}`);
}
{
  // Jump buffering: cayendo, se presiona salto 16ms antes de aterrizar y salta solo.
  const e = estadoFresco();
  const c = e.jugadores.corredor;
  c.posicion = { x: 300, y: 316 };
  c.estaEnSuelo = false;
  let aterrizoEn = null;
  let saltoEn = null;
  for (let t = 16; t <= 900; t += 16) {
    e.tiempo.transcurridoMs = t;
    if (t === 288) { e.entradas.saltosSolicitados.corredor = t; }
    actualizarMovimiento(e, 16);
    if (aterrizoEn === null && c.estaEnSuelo) { aterrizoEn = t; }
    if (c.ultimoSaltoEnMs !== 0 && saltoEn === null) { saltoEn = c.ultimoSaltoEnMs; }
  }
  comprobar("jump buffering: salta solo al aterrizar dentro de 50ms",
    aterrizoEn !== null && saltoEn !== null && saltoEn >= aterrizoEn && saltoEn - aterrizoEn <= 50,
    `aterrizo=${aterrizoEn} salto=${saltoEn}`);
}

// --- 5. Aceleración y fricción ---
{
  const e = estadoFresco();
  const c = e.jugadores.corredor;
  e.entradas.teclasPresionadas = new Set(["KeyD"]);
  const velocidades = [];
  for (let t = 16; t <= 400; t += 16) {
    e.tiempo.transcurridoMs = t;
    actualizarMovimiento(e, 16);
    velocidades.push(c.velocidad.x);
  }
  comprobar("acelera hasta 240 sin superarla",
    velocidades[0] > 0 && velocidades[0] < 240 &&
    velocidades[velocidades.length - 1] === 240 &&
    velocidades.every((v) => v <= 240));
  e.entradas.teclasPresionadas = new Set(["KeyA"]);
  let framesInvertir = -1;
  for (let t = 416; t <= 700; t += 16) {
    e.tiempo.transcurridoMs = t;
    actualizarMovimiento(e, 16);
    if (framesInvertir === -1 && c.velocidad.x < 0) { framesInvertir = (t - 400) / 16; }
  }
  comprobar("fricción rígida: invierte de dirección en <=4 frames y frena a 0",
    framesInvertir > 0 && framesInvertir <= 4 && c.velocidad.x === -240,
    `frames=${framesInvertir} vx=${c.velocidad.x}`);
}

// --- 6. Plataformas de un solo sentido ---
{
  const e = estadoFresco();
  const c = e.jugadores.corredor;
  c.posicion = { x: 540, y: 156 };
  c.estaEnSuelo = false;
  simular(e, 1500);
  comprobar("caer sobre plataforma apoya encima (y=156)", c.posicion.y === 156 && c.estaEnSuelo);

  const e2 = estadoFresco();
  const c2 = e2.jugadores.corredor;
  c2.posicion = { x: 540, y: 156 };
  c2.estaEnSuelo = true;
  simular(e2, 1500, ["KeyS"]);
  comprobar("con S desciende la plataforma (y=426)", c2.posicion.y === 426, `y=${c2.posicion.y}`);

  const e3 = estadoFresco();
  const a3 = e3.jugadores.atrapador;
  a3.posicion = { x: 540, y: 156 };
  a3.estaEnSuelo = true;
  simular(e3, 1500, ["ArrowDown"]);
  comprobar("con ↓ desciende la plataforma (y=426)", a3.posicion.y === 426, `y=${a3.posicion.y}`);
}

// --- 7. Puertas cerradas por defecto, se abren con un jugador cerca ---
// --- y disparo: se frena en paredes y puertas cerradas, no en abiertas ---
{
  const e = estadoFresco();
  const puerta = e.mapa.puertas.find((p) => p.id === "puerta-10-10");
  comprobar("las puertas empiezan cerradas", e.mapa.puertas.every((p) => p.abierta === false));

  e.jugadores.corredor.posicion = { x: 409, y: 471 };
  actualizarPuertas(e, 0);
  comprobar("con un jugador cerca la puerta se abre de inmediato",
    puerta.abierta === true && puerta.cierraEnMs === null);

  e.jugadores.corredor.posicion = { x: 300, y: 471 };
  actualizarPuertas(e, 1000);
  comprobar("al alejarse empieza la demora de 500ms", puerta.cierraEnMs === 1500);
  actualizarPuertas(e, 1499);
  comprobar("a los 1499ms sigue abierta", puerta.abierta === true);
  actualizarPuertas(e, 1500);
  comprobar("a los 500ms se cierra sola", puerta.abierta === false && puerta.cierraEnMs === null);

  const e1 = estadoFresco();
  const p1 = e1.mapa.puertas.find((p) => p.id === "puerta-10-10");
  e1.jugadores.corredor.posicion = { x: 409, y: 471 };
  actualizarPuertas(e1, 100);
  e1.jugadores.corredor.posicion = { x: 300, y: 471 };
  actualizarPuertas(e1, 200);
  comprobar("si alguien se aleja, el contador queda en 700", p1.cierraEnMs === 700);
  e1.jugadores.atrapador.posicion = { x: 409, y: 471 };
  actualizarPuertas(e1, 700);
  comprobar("cualquier jugador abre la puerta y limpia el contador",
    p1.abierta === true && p1.cierraEnMs === null);

  // Disparo hacia la izquierda desde x=340: la puerta-6-10 (x 240..280) interpone.
  const e2 = estadoFresco();
  e2.jugadores.atrapador.posicion = { x: 340, y: 471 };
  e2.jugadores.corredor.posicion = { x: 160, y: 471 };
  e2.entradas.puntero = { x: 0, y: 483 };
  e2.entradas.disparoSolicitado = true;
  actualizarDisparo(e2, 0);
  comprobar("la bala se frena en la puerta cerrada (x=280) y no acierta",
    e2.ultimoDisparo.acerto === false && e2.ultimoDisparo.destino.x === 280,
    JSON.stringify(e2.ultimoDisparo));

  const e3 = estadoFresco();
  e3.mapa.puertas.find((p) => p.id === "puerta-6-10").abierta = true;
  e3.jugadores.atrapador.posicion = { x: 340, y: 471 };
  e3.jugadores.corredor.posicion = { x: 160, y: 471 };
  e3.entradas.puntero = { x: 0, y: 483 };
  e3.entradas.disparoSolicitado = true;
  actualizarDisparo(e3, 0);
  comprobar("la bala atraviesa la puerta abierta y acierta al corredor (x=184)",
    e3.ultimoDisparo.acerto === true && e3.ultimoDisparo.destino.x === 184,
    JSON.stringify(e3.ultimoDisparo));

  const e4 = estadoFresco();
  e4.mapa.puertas.find((p) => p.id === "puerta-6-10").abierta = true;
  e4.jugadores.atrapador.posicion = { x: 340, y: 471 };
  e4.jugadores.corredor.posicion = { x: 160, y: 100 };
  e4.entradas.puntero = { x: 0, y: 483 };
  e4.entradas.disparoSolicitado = true;
  actualizarDisparo(e4, 0);
  comprobar("si falla, la bala se frena en la pared (x=120), no en el borde",
    e4.ultimoDisparo.acerto === false && e4.ultimoDisparo.destino.x === 120,
    JSON.stringify(e4.ultimoDisparo.destino));
}

// --- 8. Dash: perfil sinusoidal, lo frenan las puertas cerradas, 50% si ralentizado ---
{
  const e = estadoFresco();
  const c = e.jugadores.corredor;
  // Puertas abiertas para medir el recorrido completo sin obstáculos.
  e.mapa.puertas.forEach((p) => { p.abierta = true; });
  c.posicion = { x: 160, y: 471 };
  c.estaEnSuelo = true;
  e.entradas.teclasPresionadas = new Set(["KeyD"]);
  e.entradas.dashSolicitado = true;
  const deltas = [];
  let anterior = 160;
  for (let t = 16; t <= 600; t += 16) {
    e.tiempo.transcurridoMs = t;
    actualizarDash(e, t, 16);
    deltas.push(c.posicion.x - anterior);
    anterior = c.posicion.x;
    if (c.dashEnCurso === null) { break; }
  }
  const total = c.posicion.x - 160;
  const max = Math.max(...deltas);
  comprobar("dash recorre ~160px con perfil sinusoidal (máximo al centro)",
    Math.abs(total - 160) < 5 && deltas.indexOf(max) > 2 && deltas.indexOf(max) < deltas.length - 3,
    `total=${total.toFixed(1)} idxMax=${deltas.indexOf(max)}/${deltas.length}`);
  comprobar("dash cruza puertas abiertas (x>280)", c.posicion.x > 280, `x=${c.posicion.x.toFixed(1)}`);

  const ec = estadoFresco();
  const cc = ec.jugadores.corredor;
  ec.mapa.puertas.forEach((p) => { p.abierta = false; });
  cc.posicion = { x: 160, y: 471 };
  cc.estaEnSuelo = true;
  ec.entradas.teclasPresionadas = new Set(["KeyD"]);
  ec.entradas.dashSolicitado = true;
  for (let t = 16; t <= 600; t += 16) {
    ec.tiempo.transcurridoMs = t;
    actualizarDash(ec, t, 16);
    if (cc.dashEnCurso === null) { break; }
  }
  comprobar("dash se detiene en puerta cerrada (x<=216)", cc.posicion.x <= 216,
    `x=${cc.posicion.x.toFixed(1)}`);

  const e2 = estadoFresco();
  const c2 = e2.jugadores.corredor;
  e2.mapa.puertas.forEach((p) => { p.abierta = true; });
  c2.posicion = { x: 160, y: 471 };
  c2.estaEnSuelo = true;
  c2.ralentizadoHastaMs = 100000;
  e2.entradas.teclasPresionadas = new Set(["KeyD"]);
  e2.entradas.dashSolicitado = true;
  for (let t = 16; t <= 600; t += 16) {
    e2.tiempo.transcurridoMs = t;
    actualizarDash(e2, t, 16);
    if (c2.dashEnCurso === null) { break; }
  }
  comprobar("dash ralentizado recorre la mitad (~80px)",
    Math.abs(c2.posicion.x - 160 - 80) < 4, `total=${(c2.posicion.x - 160).toFixed(1)}`);
}

// --- 9. Captura y reinicio de ronda ---
{
  const e = estadoFresco();
  e.fase = "jugando";
  e.jugadores.atrapador.posicion = { x: 185, y: 471 };
  comprobar("superponer los sprites sin tocar las cajas no causa captura",
    evaluarFinDeRonda(e) === null);
  e.jugadores.atrapador.posicion.x = 183;
  comprobar("contacto entre jugadores cierra la ronda por captura",
    evaluarFinDeRonda(e) === "fin-ronda" && e.ronda.ganador === "atrapador" &&
    e.ronda.motivoFinal === "captura");

  const e2 = estadoFresco();
  e2.jugadores.corredor.posicion = { x: 300, y: 100 };
  e2.fase = "fin-ronda";
  e2.mapa.puertas[0].abierta = true;
  e2.mapa.puertas[1].cierraEnMs = 29000;
  prepararSiguienteRonda(e2);
  comprobar("prepararSiguienteRonda restaura posiciones iniciales",
    e2.jugadores.corredor.posicion.x === 160 && e2.jugadores.corredor.posicion.y === 471 &&
    e2.jugadores.atrapador.posicion.x === 680 && e2.jugadores.atrapador.posicion.y === 471);
  comprobar("prepararSiguienteRonda cierra las puertas y borra sus contadores",
    e2.mapa.puertas.every((p) => !p.abierta && p.cierraEnMs === null));
}

// --- 10. Persistencia del estado entre pantallas ---
{
  const almacen = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
  };
  const { guardarEstadoPartida, restaurarEstadoPartida } = await import("../js/estado/persistencia.js");
  guardarEstadoPartida(estadoPartida);
  const destino = structuredClone(estadoPartida);
  destino.mapa = { ancho: 0, alto: 0, paredes: [], plataformas: [], puertas: [] };
  const ok = restaurarEstadoPartida(destino);
  comprobar("el estado (mapa, jugadores, puertas) se guarda y restaura",
    ok === true && destino.mapa.paredes.length === 41 && destino.mapa.puertas.length === 7 &&
    destino.mapa.puertas.every((p) => p.abierta === false) &&
    destino.jugadores.corredor.posicionInicial.x === 160);
}

console.log(`\n${total - fallos}/${total} comprobaciones OK`);
if (fallos > 0) {
  console.log(`${fallos} FALLARON`);
  process.exit(1);
}
console.log("TODAS LAS PRUEBAS PASARON");
