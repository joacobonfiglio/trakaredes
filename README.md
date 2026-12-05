# Traka Contenidos

Planificador de contenidos de Instagram para los clientes de Traka (feed, calendario y tablero).

## Dónde se guardan los datos

Todo queda en el navegador (IndexedDB): clientes, publicaciones, imágenes y videos. No hay base de datos ni servidor.

- Los datos quedan ligados al navegador **y a la dirección web** donde se abre la herramienta. Si cambiás de dominio (por ejemplo, de `*.vercel.app` a un subdominio propio), descargá una copia antes e importala en la nueva dirección.
- No borres los "datos de sitios" del navegador al limpiar la caché.
- El modo incógnito no guarda nada.

## Copia de seguridad

Botón **Copia de seguridad** (arriba a la derecha):

- **Descargar copia**: genera `traka-contenidos-copia-AAAA-MM-DD.zip` con
  - `datos.json`: clientes y publicaciones (texto legible, se puede llevar a cualquier otra herramienta o base de datos).
  - `media/`: todas las imágenes y videos con su id como nombre.
- **Importar copia**: reemplaza lo que hay por el contenido de una copia.

La app avisa si pasan más de 7 días sin descargar una copia.

## Acceso con usuario y contraseña

`proxy.js` pide usuario y contraseña antes de mostrar cualquier página (Basic Auth, verificado en el servidor de Vercel).

1. Vercel → proyecto → **Settings → Environment Variables**: crear `TRAKA_USER` y `TRAKA_PASS` (entorno Production y Preview).
2. **Deployments → ⋯ → Redeploy** para que tomen efecto.

Sin esas dos variables, la web muestra un aviso y no deja entrar a nadie.

## Deploy en Vercel

1. Crear un repo en GitHub (por ejemplo `traka-contenidos`) y subir estos archivos.
2. En Vercel: **Add New → Project → Import** el repo. Framework: **Other**. Sin comando de build. Deploy.
3. Cada push a `main` vuelve a publicar. Los datos no se tocan con los deploys, porque viven en el navegador.

## Bolsa de ideas

En cada cliente, la pestaña **Ideas** funciona como un anotador con título y texto libre, guardado automático y eliminación con deshacer. Las notas se guardan dentro del cliente y se incluyen en las copias de seguridad existentes.

**Llevar al calendario** abre una publicación con el título y el texto en notas internas. Elegí fecha y formato y guardá para crearla. Cancelar conserva la nota sin crear publicaciones. La nota original permanece y **Ver publicación** abre la publicación vinculada.
