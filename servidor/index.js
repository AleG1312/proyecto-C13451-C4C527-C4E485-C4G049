// Servidor del juego: sirve las páginas y mantiene el estado autoritativo.
// Se inicia con `npm start` y se abre en http://localhost:3000.
// En la red local, los demás entran con la IP de esta máquina.

import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import { Server } from "socket.io";
import { crearGestorSalas } from "./salas.js";

const PUERTO = Number(process.env.PORT ?? 3000);
const HOST = "0.0.0.0";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Solo se publican las carpetas del cliente, no el código del servidor.
const CARPETAS_PUBLICAS = ["assets", "css", "js"];

const app = express();

for (const carpeta of CARPETAS_PUBLICAS) {
  app.use(`/${carpeta}`, express.static(path.join(RAIZ, carpeta)));
}

// Las páginas están en la raíz; se sirven solo los .html, con o sin la
// extensión en la URL (/lobby y /lobby.html llevan a la misma página).
app.get("/", (_peticion, respuesta) => {
  respuesta.sendFile(path.join(RAIZ, "index.html"));
});
app.get("/:pagina", (peticion, respuesta, siguiente) => {
  const pagina = peticion.params.pagina.replace(/\.html$/, "");

  respuesta.sendFile(`${pagina}.html`, { root: RAIZ }, (error) => {
    if (error) {
      siguiente();
    }
  });
});

const servidorHttp = createServer(app);
const io = new Server(servidorHttp);

// La partida (servidor/partida.js) se conecta con los ganchos alIniciar y
// alDetener, y usa cambiarFase, emitirSala y registrarResultado del gestor.
const salas = crearGestorSalas(io);

io.on("connection", (socket) => {
  console.log(`Conectado: ${socket.id}`);
  salas.atender(socket);

  socket.on("disconnect", (motivo) => {
    console.log(`Desconectado: ${socket.id} (${motivo})`);
  });
});

servidorHttp.listen(PUERTO, HOST, () => {
  console.log(`National Campaign en http://localhost:${PUERTO}`);
});
