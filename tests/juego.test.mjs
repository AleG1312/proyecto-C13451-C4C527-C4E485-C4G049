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
  for (let tiempoMs = 16; tiempoMs <= msTotales; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    actualizarPuertas(estado, tiempoMs);
    if (conDash) {
      actualizarDash(estado, tiempoMs, 16);
    }
    actualizarDisparo(estado, tiempoMs);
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
    mapa.puertas.every((puerta) => puerta.abierta === false && puerta.cierraEnMs === null));

  const posiciones = obtenerPosicionesIniciales(mapa, 24);
  comprobar("posiciones iniciales (160,471) y (680,471)",
    posiciones.corredor.x === 160 && posiciones.corredor.y === 471 &&
    posiciones.atrapador.x === 680 && posiciones.atrapador.y === 471);
  for (const rol of ["corredor", "atrapador"]) {
    const jugador = estadoPartida.jugadores[rol];
    comprobar(`caja de colisión de ${rol} de 24x24`, jugador.ancho === 24 && jugador.alto === 24);
    comprobar(`posición inicial de ${rol} sin colisión`,
      !chocaConObstaculo(obtenerRectangulo(jugador), estadoPartida.mapa));
  }
  comprobar("los obstáculos sólidos son paredes y puertas cerradas (48)",
    obtenerObstaculos(estadoPartida.mapa).length === 48,
    `obstáculos=${obtenerObstaculos(estadoPartida.mapa).length}`);
  comprobar("sin incluir puertas son solo las 41 paredes",
    obtenerObstaculos(estadoPartida.mapa, false).length === 41);
}

// --- 2. Límites y colisiones con paredes ---
{
  const estadoQuieto = estadoFresco();
  simular(estadoQuieto, 1000);
  comprobar("quieto se apoya en el piso (y=471)",
    estadoQuieto.jugadores.corredor.posicion.y === 471 && estadoQuieto.jugadores.corredor.estaEnSuelo);

  const estadoIzquierda = estadoFresco();
  simular(estadoIzquierda, 1500, ["KeyA"]);
  comprobar("límite izquierdo: no atraviesa la pared (x=120)",
    estadoIzquierda.jugadores.corredor.posicion.x === 120,
    `x=${estadoIzquierda.jugadores.corredor.posicion.x}`);

  const estadoDerechaCorredor = estadoFresco();
  simular(estadoDerechaCorredor, 2000, ["KeyD"]);
  comprobar("límite derecho del corredor: cruza la puerta y frena en pared (x=496)",
    estadoDerechaCorredor.jugadores.corredor.posicion.x === 496,
    `x=${estadoDerechaCorredor.jugadores.corredor.posicion.x}`);

  const estadoDerechaAtrapador = estadoFresco();
  simular(estadoDerechaAtrapador, 2000, ["ArrowRight"]);
  comprobar("límite derecho del atrapador (x=896)",
    estadoDerechaAtrapador.jugadores.atrapador.posicion.x === 896,
    `x=${estadoDerechaAtrapador.jugadores.atrapador.posicion.x}`);

  const estadoParedInterior = estadoFresco();
  const corredor = estadoParedInterior.jugadores.corredor;
  corredor.posicion = { x: 250, y: 150 };
  corredor.estaEnSuelo = false;
  simular(estadoParedInterior, 1500);
  comprobar("se apoya encima de una pared interior (y=246)",
    corredor.posicion.y === 246 && corredor.estaEnSuelo, `y=${corredor.posicion.y}`);
}

// --- 3. Controles simultáneos de ambos jugadores ---
{
  const estado = estadoFresco();
  simular(estado, 1000, ["KeyD", "ArrowLeft"]);
  comprobar("ambos jugadores se mueven a la vez",
    estado.jugadores.corredor.posicion.x > 160 && estado.jugadores.atrapador.posicion.x < 680,
    `corredor=${estado.jugadores.corredor.posicion.x} atrapador=${estado.jugadores.atrapador.posicion.x}`);
}

// --- 4. Salto, coyote time y jump buffering (ventana compartida de 50ms) ---
{
  const estado = estadoFresco();
  simular(estado, 300);
  estado.entradas.saltosSolicitados.corredor = estado.tiempo.transcurridoMs;
  let yMin = Infinity;
  let saltosExtras = 0;
  for (let tiempoMs = 316; tiempoMs <= 1400; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    estado.entradas.saltosSolicitados.corredor = tiempoMs; // intento en cada frame (peor caso)
    const velocidadAntes = estado.jugadores.corredor.velocidad.y;
    const enSueloAntes = estado.jugadores.corredor.estaEnSuelo;
    actualizarMovimiento(estado, 16);
    const corredor = estado.jugadores.corredor;
    if (!enSueloAntes && velocidadAntes >= 0 && corredor.velocidad.y < 0) { saltosExtras += 1; }
    yMin = Math.min(yMin, corredor.posicion.y);
    if (corredor.estaEnSuelo && tiempoMs > 400) { break; }
  }
  comprobar("salto normal: sube ~100px y aterriza de nuevo",
    yMin >= 364 && yMin <= 376 && estado.jugadores.corredor.posicion.y === 471, `yMin=${yMin}`);
  comprobar("no hay doble salto en el apex", saltosExtras === 0, `extras=${saltosExtras}`);
}
{
  // Coyote: apoyado en plataforma (fila 9 col 8), sale del borde y salta dentro de 50ms.
  const estado = estadoFresco();
  const corredor = estado.jugadores.corredor;
  corredor.posicion = { x: 330, y: 381 };
  corredor.estaEnSuelo = true;
  for (let tiempoMs = 16; tiempoMs <= 300; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    actualizarMovimiento(estado, 16);
  }
  estado.entradas.teclasPresionadas = new Set(["KeyA"]);
  let salioEn = null;
  let salto = false;
  for (let tiempoMs = 316; tiempoMs <= 900; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    if (salioEn === null && !corredor.estaEnSuelo) { salioEn = tiempoMs; }
    if (salioEn !== null && tiempoMs - salioEn <= 50 && !salto) {
      estado.entradas.saltosSolicitados.corredor = tiempoMs;
    }
    actualizarMovimiento(estado, 16);
    if (corredor.velocidad.y < 0) { salto = true; break; }
  }
  comprobar("coyote time: salta dentro de 50ms de caer del borde", salto, `salioEn=${salioEn}`);
}
{
  // Jump buffering: cayendo, se presiona salto 16ms antes de aterrizar y salta solo.
  const estado = estadoFresco();
  const corredor = estado.jugadores.corredor;
  corredor.posicion = { x: 300, y: 316 };
  corredor.estaEnSuelo = false;
  let aterrizoEn = null;
  let saltoEn = null;
  for (let tiempoMs = 16; tiempoMs <= 900; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    if (tiempoMs === 288) { estado.entradas.saltosSolicitados.corredor = tiempoMs; }
    actualizarMovimiento(estado, 16);
    if (aterrizoEn === null && corredor.estaEnSuelo) { aterrizoEn = tiempoMs; }
    if (corredor.ultimoSaltoEnMs !== 0 && saltoEn === null) { saltoEn = corredor.ultimoSaltoEnMs; }
  }
  comprobar("jump buffering: salta solo al aterrizar dentro de 50ms",
    aterrizoEn !== null && saltoEn !== null && saltoEn >= aterrizoEn && saltoEn - aterrizoEn <= 50,
    `aterrizo=${aterrizoEn} salto=${saltoEn}`);
}

// --- 5. Aceleración y fricción ---
{
  const estado = estadoFresco();
  const corredor = estado.jugadores.corredor;
  estado.entradas.teclasPresionadas = new Set(["KeyD"]);
  const velocidades = [];
  for (let tiempoMs = 16; tiempoMs <= 400; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    actualizarMovimiento(estado, 16);
    velocidades.push(corredor.velocidad.x);
  }
  comprobar("acelera hasta 240 sin superarla",
    velocidades[0] > 0 && velocidades[0] < 240 &&
    velocidades[velocidades.length - 1] === 240 &&
    velocidades.every((velocidad) => velocidad <= 240));
  estado.entradas.teclasPresionadas = new Set(["KeyA"]);
  let framesInvertir = -1;
  for (let tiempoMs = 416; tiempoMs <= 700; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    actualizarMovimiento(estado, 16);
    if (framesInvertir === -1 && corredor.velocidad.x < 0) { framesInvertir = (tiempoMs - 400) / 16; }
  }
  comprobar("fricción rígida: invierte de dirección en <=4 frames y frena a 0",
    framesInvertir > 0 && framesInvertir <= 4 && corredor.velocidad.x === -240,
    `frames=${framesInvertir} vx=${corredor.velocidad.x}`);
}

// --- 6. Plataformas de un solo sentido ---
{
  const estadoCaida = estadoFresco();
  const corredorCaida = estadoCaida.jugadores.corredor;
  corredorCaida.posicion = { x: 540, y: 156 };
  corredorCaida.estaEnSuelo = false;
  simular(estadoCaida, 1500);
  comprobar("caer sobre plataforma apoya encima (y=156)",
    corredorCaida.posicion.y === 156 && corredorCaida.estaEnSuelo);

  const estadoBajaCorredor = estadoFresco();
  const corredorBaja = estadoBajaCorredor.jugadores.corredor;
  corredorBaja.posicion = { x: 540, y: 156 };
  corredorBaja.estaEnSuelo = true;
  simular(estadoBajaCorredor, 1500, ["KeyS"]);
  comprobar("con S desciende la plataforma (y=426)", corredorBaja.posicion.y === 426,
    `y=${corredorBaja.posicion.y}`);

  const estadoBajaAtrapador = estadoFresco();
  const atrapadorBaja = estadoBajaAtrapador.jugadores.atrapador;
  atrapadorBaja.posicion = { x: 540, y: 156 };
  atrapadorBaja.estaEnSuelo = true;
  simular(estadoBajaAtrapador, 1500, ["ArrowDown"]);
  comprobar("con ↓ desciende la plataforma (y=426)", atrapadorBaja.posicion.y === 426,
    `y=${atrapadorBaja.posicion.y}`);
}

// --- 7. Puertas cerradas por defecto, se abren con un jugador cerca ---
// --- y disparo: se frena en paredes y puertas cerradas, no en abiertas ---
{
  const estado = estadoFresco();
  const puerta = estado.mapa.puertas.find((cadaPuerta) => cadaPuerta.id === "puerta-10-10");
  comprobar("las puertas empiezan cerradas",
    estado.mapa.puertas.every((cadaPuerta) => cadaPuerta.abierta === false));

  estado.jugadores.corredor.posicion = { x: 409, y: 471 };
  actualizarPuertas(estado, 0);
  comprobar("con un jugador cerca la puerta se abre de inmediato",
    puerta.abierta === true && puerta.cierraEnMs === null);

  estado.jugadores.corredor.posicion = { x: 300, y: 471 };
  actualizarPuertas(estado, 1000);
  comprobar("al alejarse empieza la demora de 500ms", puerta.cierraEnMs === 1500);
  actualizarPuertas(estado, 1499);
  comprobar("a los 1499ms sigue abierta", puerta.abierta === true);
  actualizarPuertas(estado, 1500);
  comprobar("a los 500ms se cierra sola", puerta.abierta === false && puerta.cierraEnMs === null);

  const estadoAlejarse = estadoFresco();
  const puertaAlejarse = estadoAlejarse.mapa.puertas.find((cadaPuerta) => cadaPuerta.id === "puerta-10-10");
  estadoAlejarse.jugadores.corredor.posicion = { x: 409, y: 471 };
  actualizarPuertas(estadoAlejarse, 100);
  estadoAlejarse.jugadores.corredor.posicion = { x: 300, y: 471 };
  actualizarPuertas(estadoAlejarse, 200);
  comprobar("si alguien se aleja, el contador queda en 700", puertaAlejarse.cierraEnMs === 700);
  estadoAlejarse.jugadores.atrapador.posicion = { x: 409, y: 471 };
  actualizarPuertas(estadoAlejarse, 700);
  comprobar("cualquier jugador abre la puerta y limpia el contador",
    puertaAlejarse.abierta === true && puertaAlejarse.cierraEnMs === null);

  // Disparo hacia la izquierda desde x=340: la puerta-6-10 (x 240..280) interpone.
  const estadoPuertaCerrada = estadoFresco();
  estadoPuertaCerrada.jugadores.atrapador.posicion = { x: 340, y: 471 };
  estadoPuertaCerrada.jugadores.corredor.posicion = { x: 160, y: 471 };
  estadoPuertaCerrada.entradas.puntero = { x: 0, y: 483 };
  estadoPuertaCerrada.entradas.disparoSolicitado = true;
  actualizarDisparo(estadoPuertaCerrada, 0);
  comprobar("la bala se frena en la puerta cerrada (x=280) y no acierta",
    estadoPuertaCerrada.ultimoDisparo.acerto === false && estadoPuertaCerrada.ultimoDisparo.destino.x === 280,
    JSON.stringify(estadoPuertaCerrada.ultimoDisparo));

  const estadoAcierto = estadoFresco();
  estadoAcierto.mapa.puertas.find((cadaPuerta) => cadaPuerta.id === "puerta-6-10").abierta = true;
  estadoAcierto.jugadores.atrapador.posicion = { x: 340, y: 471 };
  estadoAcierto.jugadores.corredor.posicion = { x: 160, y: 471 };
  estadoAcierto.entradas.puntero = { x: 0, y: 483 };
  estadoAcierto.entradas.disparoSolicitado = true;
  actualizarDisparo(estadoAcierto, 0);
  comprobar("la bala atraviesa la puerta abierta y acierta al corredor (x=184)",
    estadoAcierto.ultimoDisparo.acerto === true && estadoAcierto.ultimoDisparo.destino.x === 184,
    JSON.stringify(estadoAcierto.ultimoDisparo));

  const estadoFallo = estadoFresco();
  estadoFallo.mapa.puertas.find((cadaPuerta) => cadaPuerta.id === "puerta-6-10").abierta = true;
  estadoFallo.jugadores.atrapador.posicion = { x: 340, y: 471 };
  estadoFallo.jugadores.corredor.posicion = { x: 160, y: 100 };
  estadoFallo.entradas.puntero = { x: 0, y: 483 };
  estadoFallo.entradas.disparoSolicitado = true;
  actualizarDisparo(estadoFallo, 0);
  comprobar("si falla, la bala se frena en la pared (x=120), no en el borde",
    estadoFallo.ultimoDisparo.acerto === false && estadoFallo.ultimoDisparo.destino.x === 120,
    JSON.stringify(estadoFallo.ultimoDisparo.destino));
}

// --- 8. Dash: perfil sinusoidal, lo frenan las puertas cerradas, 50% si ralentizado ---
{
  const estado = estadoFresco();
  const corredor = estado.jugadores.corredor;
  // Puertas abiertas para medir el recorrido completo sin obstáculos.
  estado.mapa.puertas.forEach((cadaPuerta) => { cadaPuerta.abierta = true; });
  corredor.posicion = { x: 160, y: 471 };
  corredor.estaEnSuelo = true;
  estado.entradas.teclasPresionadas = new Set(["KeyD"]);
  estado.entradas.dashSolicitado = true;
  const deltas = [];
  let anterior = 160;
  for (let tiempoMs = 16; tiempoMs <= 600; tiempoMs += 16) {
    estado.tiempo.transcurridoMs = tiempoMs;
    actualizarDash(estado, tiempoMs, 16);
    deltas.push(corredor.posicion.x - anterior);
    anterior = corredor.posicion.x;
    if (corredor.dashEnCurso === null) { break; }
  }
  const recorrido = corredor.posicion.x - 160;
  const deltaMaximo = Math.max(...deltas);
  comprobar("dash recorre ~160px con perfil sinusoidal (máximo al centro)",
    Math.abs(recorrido - 160) < 5 && deltas.indexOf(deltaMaximo) > 2 &&
    deltas.indexOf(deltaMaximo) < deltas.length - 3,
    `total=${recorrido.toFixed(1)} idxMax=${deltas.indexOf(deltaMaximo)}/${deltas.length}`);
  comprobar("dash cruza puertas abiertas (x>280)", corredor.posicion.x > 280,
    `x=${corredor.posicion.x.toFixed(1)}`);

  const estadoCerradas = estadoFresco();
  const corredorCerradas = estadoCerradas.jugadores.corredor;
  estadoCerradas.mapa.puertas.forEach((cadaPuerta) => { cadaPuerta.abierta = false; });
  corredorCerradas.posicion = { x: 160, y: 471 };
  corredorCerradas.estaEnSuelo = true;
  estadoCerradas.entradas.teclasPresionadas = new Set(["KeyD"]);
  estadoCerradas.entradas.dashSolicitado = true;
  for (let tiempoMs = 16; tiempoMs <= 600; tiempoMs += 16) {
    estadoCerradas.tiempo.transcurridoMs = tiempoMs;
    actualizarDash(estadoCerradas, tiempoMs, 16);
    if (corredorCerradas.dashEnCurso === null) { break; }
  }
  comprobar("dash se detiene en puerta cerrada (x<=216)", corredorCerradas.posicion.x <= 216,
    `x=${corredorCerradas.posicion.x.toFixed(1)}`);

  const estadoRalentizado = estadoFresco();
  const corredorRalentizado = estadoRalentizado.jugadores.corredor;
  estadoRalentizado.mapa.puertas.forEach((cadaPuerta) => { cadaPuerta.abierta = true; });
  corredorRalentizado.posicion = { x: 160, y: 471 };
  corredorRalentizado.estaEnSuelo = true;
  corredorRalentizado.ralentizadoHastaMs = 100000;
  estadoRalentizado.entradas.teclasPresionadas = new Set(["KeyD"]);
  estadoRalentizado.entradas.dashSolicitado = true;
  for (let tiempoMs = 16; tiempoMs <= 600; tiempoMs += 16) {
    estadoRalentizado.tiempo.transcurridoMs = tiempoMs;
    actualizarDash(estadoRalentizado, tiempoMs, 16);
    if (corredorRalentizado.dashEnCurso === null) { break; }
  }
  comprobar("dash ralentizado recorre la mitad (~80px)",
    Math.abs(corredorRalentizado.posicion.x - 160 - 80) < 4,
    `total=${(corredorRalentizado.posicion.x - 160).toFixed(1)}`);
}

// --- 9. Captura y reinicio de ronda ---
{
  const estado = estadoFresco();
  estado.fase = "jugando";
  estado.jugadores.atrapador.posicion = { x: 185, y: 471 };
  comprobar("superponer los sprites sin tocar las cajas no causa captura",
    evaluarFinDeRonda(estado) === null);
  estado.jugadores.atrapador.posicion.x = 183;
  comprobar("contacto entre jugadores cierra la ronda por captura",
    evaluarFinDeRonda(estado) === "fin-ronda" && estado.ronda.ganador === "atrapador" &&
    estado.ronda.motivoFinal === "captura");

  const estadoReinicio = estadoFresco();
  estadoReinicio.jugadores.corredor.posicion = { x: 300, y: 100 };
  estadoReinicio.fase = "fin-ronda";
  estadoReinicio.mapa.puertas[0].abierta = true;
  estadoReinicio.mapa.puertas[1].cierraEnMs = 29000;
  prepararSiguienteRonda(estadoReinicio);
  comprobar("prepararSiguienteRonda restaura posiciones iniciales",
    estadoReinicio.jugadores.corredor.posicion.x === 160 && estadoReinicio.jugadores.corredor.posicion.y === 471 &&
    estadoReinicio.jugadores.atrapador.posicion.x === 680 && estadoReinicio.jugadores.atrapador.posicion.y === 471);
  comprobar("prepararSiguienteRonda cierra las puertas y borra sus contadores",
    estadoReinicio.mapa.puertas.every((cadaPuerta) => !cadaPuerta.abierta && cadaPuerta.cierraEnMs === null));
}

// --- 10. Persistencia del estado entre pantallas ---
{
  const almacen = new Map();
  globalThis.sessionStorage = {
    getItem: (clave) => (almacen.has(clave) ? almacen.get(clave) : null),
    setItem: (clave, valor) => almacen.set(clave, String(valor)),
    removeItem: (clave) => almacen.delete(clave),
  };
  const { guardarEstadoPartida, restaurarEstadoPartida } = await import("../js/estado/persistencia.js");
  guardarEstadoPartida(estadoPartida);
  const destino = structuredClone(estadoPartida);
  destino.mapa = { ancho: 0, alto: 0, paredes: [], plataformas: [], puertas: [] };
  const restaurado = restaurarEstadoPartida(destino);
  comprobar("el estado (mapa, jugadores, puertas) se guarda y restaura",
    restaurado === true && destino.mapa.paredes.length === 41 && destino.mapa.puertas.length === 7 &&
    destino.mapa.puertas.every((cadaPuerta) => cadaPuerta.abierta === false) &&
    destino.jugadores.corredor.posicionInicial.x === 160);
}

console.log(`\n${total - fallos}/${total} comprobaciones OK`);
if (fallos > 0) {
  console.log(`${fallos} FALLARON`);
  process.exit(1);
}
console.log("TODAS LAS PRUEBAS PASARON");
