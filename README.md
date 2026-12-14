# Traka Contenidos

Planificador de Instagram para clientes de Traka: feed, calendario, tablero y bolsa de ideas.

## Guardado compartido entre computadoras

La nueva versión conserva el acceso actual con `TRAKA_USER` y `TRAKA_PASS`. Clientes, publicaciones, ideas y referencias de archivos se guardan en un Blob privado; las imágenes y los videos también permanecen en almacenamiento privado. Los archivos se suben directamente desde el navegador, incluidos videos de hasta 250 MB, sin enviarlos a través de una función de 4,5 MB.

Las API verifican la contraseña y el origen de las escrituras. La versión del plan se guarda con ETag y escrituras condicionales: una computadora no puede sobrescribir una versión más reciente. Si hay un conflicto, se puede descargar una copia y cargar la versión de la nube, conservando los cambios locales como recuperables.

Cada navegador mantiene una caché en `traka-contenidos-cloud-v1`. El almacenamiento anterior, `traka-contenidos`, se conserva intacto. Al abrir por primera vez:

- Si la nube está vacía, los contenidos anteriores se trasladan automáticamente.
- Si ya existe un plan en la nube, aparece una opción para añadir los contenidos locales como clientes recuperados, sin sobrescribir registros.
- Si no hay conexión, se abre la caché local y se muestra el estado pendiente. Los cambios no se marcan como sincronizados hasta que el servidor confirma el guardado.

Los ejemplos de un navegador nuevo no inicializan el plan remoto hasta que se hace un cambio. El botón **Actualizar desde la nube** trae la versión guardada por otro equipo. Las preferencias de interfaz siguen siendo propias de cada navegador.

## Activación pendiente antes de publicar

1. En el proyecto Vercel `trakaredes` (`prj_QLtR8DjiufF4XBdI3dwsOGYtnUZw`), crear un almacén Vercel Blob con acceso **Private** y conectarlo al proyecto.
2. Confirmar que el proyecto recibe `BLOB_STORE_ID` (OIDC) o `BLOB_READ_WRITE_TOKEN`, según el método de conexión. Mantener `TRAKA_USER` y `TRAKA_PASS` en Production.
3. Publicar esta rama y abrir `https://trakaredes.vercel.app/` desde el navegador que contiene los contenidos actuales. Esperar a **Guardado en la nube**.
4. Abrir la misma dirección en otra computadora, entrar con el usuario y contraseña habituales y verificar los contenidos.

La conexión MCP de Vercel disponible durante la implementación rechazó la creación del Blob con HTTP 403. El cambio queda preparado en una rama; no se reemplaza la versión de producción hasta activar el almacenamiento.

## Copias de seguridad

**Copia de seguridad → Descargar copia** genera un ZIP con `datos.json` y todas las imágenes y videos, incluidos los que se descargan del almacenamiento privado. **Importar copia** permite añadir registros o reemplazar el plan actual; los cambios se sincronizan en la nube. No se eliminan automáticamente archivos remotos.

## Desarrollo y validación

```sh
npm ci
npm test
npm run build
```

El build genera `dist/index.html`, `cloud-sync.js` y el cliente de subida empaquetado localmente. Las funciones están en `api/` y cada una verifica la autenticación además del proxy existente.

Las pruebas cubren autenticación, persistencia del plan y las ideas, conflictos por ETag, apertura desde otra computadora, cambios sin conexión y migración conservando intactos los archivos originales. Se requiere una prueba final con el Blob conectado para verificar las subidas reales y el acceso entre dispositivos en producción.
