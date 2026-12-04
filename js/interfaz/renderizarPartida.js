import { dibujarHabilidades } from "./dibujarHabilidades.js";
import { crearPaletaMapa, dibujarMapa } from "./dibujarMapa.js";
import { dibujarEfectos } from "./efectos.js";
import { crearSelectorCuadro } from "./animacionPersonajes.js";

// El sprite sobresale de la caja física, centrado y con los pies alineados.
const TAMANO_SPRITE_PX = 40;

/**
 * Carga una imagen antes de intentar dibujarla.
 * @param {string} ruta
 * @returns {Promise<HTMLImageElement>}
 */
function cargarImagen(ruta) {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    imagen.addEventListener("load", () => resolver(imagen), { once: true });
    imagen.addEventListener("error", rechazar, { once: true });
    imagen.src = ruta;
  });
}

/**
 * Prepara una función que dibuja el mapa y los personajes según el estado.
 * @param {HTMLCanvasElement} canvas
 * @param {import("../estado/tipos.js").EstadoPartida} estado
 */
export async function crearRenderizadorPartida(canvas, estado) {
  const contexto = canvas.getContext("2d");

  if (contexto === null) {
    throw new Error("No se pudo preparar el canvas del juego.");
  }

  // Se precargan los seis cuadros de cada personaje antes de iniciar el juego.
  const imagenes = Object.fromEntries(await Promise.all(
    Object.entries(estado.jugadores).map(async ([rol, jugador]) => {
      const cuadros = ["der", "izq"].flatMap((direccion) =>
        [0, 1, 2].map((indice) => `${direccion}_${indice}`));
      const entradas = await Promise.all(cuadros.map(async (cuadro) => [
        cuadro,
        await cargarImagen(
          `assets/players/${jugador.apariencia.prefijo}_${cuadro}.png`,
        ),
      ]));
      return [rol, Object.fromEntries(entradas)];
    }),
  ));
  const selectores = Object.fromEntries(
    Object.keys(estado.jugadores).map((rol) => [rol, crearSelectorCuadro(rol)]),
  );
  contexto.imageSmoothingEnabled = false;
  const paletaMapa = crearPaletaMapa();

  return function renderizarPartida() {
    contexto.clearRect(0, 0, canvas.width, canvas.height);
    dibujarMapa(contexto, estado.mapa, paletaMapa);

    Object.entries(estado.jugadores).forEach(([rol, jugador]) => {
      contexto.drawImage(
        imagenes[rol][selectores[rol](estado)],
        jugador.posicion.x + (jugador.ancho - TAMANO_SPRITE_PX) / 2,
        jugador.posicion.y + jugador.alto - TAMANO_SPRITE_PX,
        TAMANO_SPRITE_PX,
        TAMANO_SPRITE_PX,
      );
    });

    dibujarHabilidades(contexto, estado);
    dibujarEfectos(contexto, estado);
  };
}
