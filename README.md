# BetterBot

Plataforma autoalojada para gestionar bots de Discord desde una interfaz web. Una sola instalación permite conectar varios bots, cada uno con sus propios servidores, configuraciones, comandos y datos completamente aislados.

## Características

- **Multi-bot**: una cuenta administra varios bots de Discord de forma independiente.
- **Aislamiento por bot**: la configuración de un bot nunca se mezcla con la de otro, incluso si comparten los mismos servidores.
- **Instalador web**: asistente guiado para configurar la instancia, la base de datos y el primer bot.
- **Base de datos flexible**: SQLite local para instancias pequeñas, MySQL o PostgreSQL para producción.
- **Sin dependencia de servicios externos**: funciona por completo en tu propio servidor.
- **Moderación, roles, registros, automatización y utilidades**: todos los módulos disponibles sin restricciones.

## Módulos

| Módulo           | Qué incluye                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| Automod          | 9 reglas con castigos combinables, listas de enlaces y palabras, canal trampa y canal solo multimedia |
| Moderación       | Ban, kick, timeout, warns, purge y historial de casos con filtros                                     |
| Auto-purge       | Borrado periódico por canal y tipo de mensaje                                                         |
| Roles            | Autoroles, roles pegados al volver, roles programados y roles temporales                              |
| Reaction roles   | 8 tipos de comportamiento, hasta 20 pares por mensaje y reparto automático                            |
| Tags             | Comandos personalizados con TagScript, validación y vista previa                                      |
| Triggers         | Respuestas automáticas por patrón, incluyendo expresiones regulares                                   |
| Embeds           | Plantillas reutilizables, envío a cualquier canal y edición de mensajes ya enviados                   |
| Bienvenidas      | Mensajes de entrada, salida, baneo y privado con variables                                            |
| Registros        | 21 eventos con canales separados por categoría                                                        |
| Niveles          | XP por mensaje, tarjetas renderizadas, recompensas por rol y leaderboard                              |
| Sugerencias      | Buzón, votos, anonimato y decisiones con motivo                                                       |
| Starboard        | Mensajes destacados por reacciones con umbral configurable                                            |
| Feeds            | Anuncios con mención temporal de rol y fuentes RSS, Reddit, YouTube y Twitch                          |
| Utilidades       | Mensajes fijados con republicación, destacados por palabra, encuestas, sorteos y recordatorios        |
| Voz y cumpleaños | Roles por canal de voz y anuncio de cumpleaños                                                        |
| Personalización  | Nombre, descripción, avatar y banner por bot                                                          |

### Activar y desactivar módulos

Cada servidor tiene una sección **Módulos** en el panel con un interruptor por módulo. Al añadir el bot a un servidor todos los módulos empiezan desactivados, salvo la moderación, que se considera imprescindible y está siempre activa.

- Un módulo desactivado no ejecuta sus comandos (el bot responde con un aviso efímero que indica dónde activarlo), no reacciona a eventos y sus tareas periódicas ignoran el servidor.
- Desactivar un módulo no borra su configuración: al reactivarlo se recupera lo que ya estaba guardado.
- Los ajustes existentes se conservan tal cual: un módulo que ya estaba activo sigue activo.
- El bot comprueba el estado con una caché en memoria de diez segundos, que es lo que tarda un cambio del panel en aplicarse.

### Embeds

La sección **Embeds** del panel combina un constructor visual con una pestaña de JSON crudo.

- Cada embed guardado es una **plantilla** independiente. Puedes tener tantas como quieras y enviar cualquiera de ellas a cualquier canal, las veces que haga falta. Nada se publica solo: el envío siempre lo inicia el botón **Enviar**.
- El canal de destino se elige entre los canales de texto y de anuncios del servidor en los que el bot puede escribir. El panel los obtiene de la API de Discord con el token del bot y los guarda en memoria cinco minutos; si la consulta falla, se puede escribir el ID a mano.
- Para **editar un mensaje ya enviado**, pega su ID o su enlace y pulsa **Cargar**. El panel descarga el mensaje, comprueba que lo envió el propio bot y carga su embed en el editor. **Actualizar mensaje** modifica ese mismo mensaje; también puedes guardarlo como plantilla nueva.
- Cada envío y cada edición quedan en la auditoría (`embed.send`, `embed.update`). Con el módulo desactivado se pueden preparar plantillas, pero no enviarlas ni editar mensajes.

## Usuarios y permisos

El administrador de la instancia gestiona las cuentas desde **Usuarios** (`/dashboard/users`), una página que solo él puede ver; para el resto responde 404.

- **Alta y edición**: correo, nombre de usuario, nombre visible, contraseña (con la misma política que el instalador) y rol de administrador de la instancia. El correo y el usuario se guardan en minúsculas.
- **Deshabilitar**: la cuenta deja de poder iniciar sesión y se cierran todas sus sesiones abiertas.
- **Eliminar**: pide confirmación. No se puede eliminar la propia cuenta, al último administrador activo ni a un usuario que sea propietario de bots.
- **Asignar bots**: cada usuario puede recibir acceso a bots concretos con uno de estos roles:

| Rol           | Qué puede hacer                                                                 |
| ------------- | ------------------------------------------------------------------------------- |
| Propietario   | Control total. Lo tienen el dueño del bot y los administradores de la instancia |
| Administrador | Gestiona el bot por completo: configuración, servidores, módulos y envíos       |
| Solo lectura  | Ve el panel y los datos, pero el servidor rechaza cualquier cambio              |

Un usuario sin acceso a un bot no lo ve en la lista y recibe 404 si abre su dirección. Todas las operaciones quedan en la auditoría (`user.create`, `user.update`, `user.disable`, `user.enable`, `user.delete`, `user.bot.grant`, `user.bot.revoke`).

Para iniciar sesión se puede usar el correo o el nombre de usuario indistintamente, sin distinguir mayúsculas.

## Actualizaciones

El panel comprueba si hay una versión más reciente publicada en GitHub consultando la última release del repositorio oficial (`Jozeeh/BetterBot`). La respuesta se guarda en caché durante una hora y se puede forzar desde **Actualizaciones** (`/dashboard/update`), una página visible solo para el administrador de la instancia.

- Muestra la versión actual, la última versión publicada, la fecha de publicación y las notas de la release con formato Markdown, con enlace a la release en GitHub.
- Indica si estás en la última versión, si hay una versión nueva disponible, si todavía no hay releases publicadas o si no se pudo comprobar.
- El enlace **Actualizaciones** de la barra lateral muestra un indicador «Nueva» cuando hay una actualización disponible.
- La variable opcional `GITHUB_TOKEN` sube el límite de peticiones de la API de GitHub; sin ella funciona igual con el límite público. Con `UPDATE_REPO=owner/repo` se puede consultar otro repositorio.
- `BETTERBOT_DEPLOY=docker` fuerza la detección de Docker (útil en contenedores que no tienen `/.dockerenv`) para mostrar las instrucciones de actualización del contenedor.

### Actualizar desde el panel

Cuando el despliegue lo permite y hay una versión nueva, la página **Actualizaciones** muestra el botón **Actualizar a vX.Y.Z** (solo para el administrador de la instancia). El panel avisa de que se descargan los cambios, se instalan dependencias y se compila, y de que el panel se reinicia al terminar.

Requisitos para la actualización automática:

- Un checkout git con el remoto `origin` apuntando al repositorio oficial `Jozeeh/BetterBot` (HTTPS o SSH) y con `pnpm-lock.yaml` y `apps/web/scripts/start.mjs`.
- El árbol de trabajo limpio (`git status --porcelain` vacío). Si hay cambios locales, el botón no aparece y se muestra un aviso.
- Una build de producción arrancada con `pnpm start` (`scripts/start.mjs`), no con `pnpm dev`.

Al pulsar el botón se lanza `scripts/update.mjs vX.Y.Z` en segundo plano y el panel consulta el estado cada dos segundos mostrando los pasos, su detalle y las últimas líneas del registro. Los pasos son:

1. **comprobar**: verifica que `origin` es el repositorio oficial y que no hay cambios locales.
2. **descargar**: ejecuta `git fetch --tags --force origin`.
3. **cambiar versión**: ejecuta `git checkout -B deploy vX.Y.Z` (deja el repositorio en la rama local `deploy` apuntando al tag instalado).
4. **instalar dependencias**: ejecuta `pnpm install --frozen-lockfile`.
5. **generar Prisma**: ejecuta `pnpm --filter @betterbot/db generate`.
6. **compilar**: ejecuta `pnpm build` con `DATABASE_URL` y `DATABASE_PROVIDER` de placeholder si no están definidos en el entorno.

El progreso se guarda en `data/update-state.json` y la salida en `data/update.log`; un bloqueo en `data/update.lock` impide lanzar dos actualizaciones a la vez. Si algún paso falla, la actualización se detiene, se muestra el error y el panel no se reinicia.

Si todo termina bien se crea `data/restart.flag` y se envía `SIGTERM` al proceso web. **El reinicio lo hace `scripts/start.mjs`**: borra el flag, detiene el bot, vuelve a preparar el standalone y relanza web y bot. Si arrancas la instancia con systemd o pm2 usando `pnpm start`, el supervisor es el mismo y gestiona el flag; si lanzas el servidor web por otro medio sin `scripts/start.mjs`, reinicia el servicio manualmente.

### Docker y despliegues manuales

- En Docker (o con `BETTERBOT_DEPLOY=docker`) el panel no ejecuta el actualizador y muestra las instrucciones para actualizar desde el host: `docker compose pull && docker compose up -d`.
- En desarrollo o en despliegues que no son un checkout git oficial, la actualización automática no está disponible y el panel muestra los comandos manuales: `git fetch --tags && git checkout vX.Y.Z && pnpm install --frozen-lockfile && pnpm build`, seguidos de reiniciar el servicio.

## Comandos

El bot registra 39 comandos de barra:

| Grupo          | Comandos                                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Básicos        | `help`, `ping`, `config`, `prefix`                                                                                                        |
| Información    | `members`, `avatars`, `serverinfo`, `charinfo`, `permissions`                                                                             |
| Moderación     | `ban`, `kick`, `timeout`, `untimeout`, `warn`, `warns`, `purge`, `softban`, `tempban`, `massban`, `report`, `lockdown`, `unlock`, `notes` |
| Registros      | `log`                                                                                                                                     |
| Roles y rangos | `autorole`, `timedrole`, `temprole`, `roles`, `rank`                                                                                      |
| Contenido      | `tag`, `embed`                                                                                                                            |
| Comunidad      | `suggest`, `poll`, `giveaway`, `reminder`                                                                                                 |
| Niveles        | `nivel`, `leaderboard`, `level`                                                                                                           |
| Voz            | `voicelink`                                                                                                                               |

Los tags también se pueden invocar escribiendo uno de los prefijos configurados con `/prefix` seguido del nombre del tag.

La cobertura está verificada por pruebas: el registro en Discord coincide exactamente con el catálogo de comandos marcados como implementados, y cada comando está asociado a su módulo o marcado como básico.

## Requisitos

- Node.js 22 o superior
- pnpm 9 o superior
- 512 MB de RAM (instancia ligera) / 2 GB (instancia escalable)
- Un bot de Discord con su token

## Instalación

```bash
git clone https://github.com/Jozeeh/BetterBot.git
cd BetterBot
pnpm install
pnpm dev
```

La aplicación queda disponible en `http://localhost:3000`. En la primera ejecución redirige automáticamente al instalador.

### Instalador web

El asistente se abre en `/install` y guía estos pasos:

1. **Requisitos**: comprueba la versión de Node y los permisos de escritura.
2. **Idioma**: español o inglés.
3. **Base de datos**: SQLite, MySQL o PostgreSQL con prueba de conexión real.
4. **Administrador**: cuenta principal de la instancia.
5. **Instancia**: nombre, dirección pública, zona horaria y modo de ejecución.
6. **Integraciones**: claves opcionales de Twitch y YouTube.
7. **Primer bot**: token de Discord validado y almacenado cifrado.
8. **Resumen**: aplica la configuración y bloquea el instalador.

Al finalizar se crea `data/install.lock`, que impide volver a ejecutar el asistente: desde ese momento cualquier ruta de `/install` redirige a `/login`. Si necesitas reinstalar, elimina ese archivo de forma manual.

## Modos de ejecución

| Modo      | Procesos | Base de datos      | Redis | Recomendado para    |
| --------- | -------- | ------------------ | ----- | ------------------- |
| Ligero    | 1        | SQLite             | No    | Instancias pequeñas |
| Escalable | 3 o más  | PostgreSQL o MySQL | Sí    | Producción          |

El modo se elige durante la instalación y puede cambiarse después desde la administración.

## Estructura de la base de datos

El esquema se organiza alrededor de la entidad `bots`, que actúa como raíz de aislamiento. Toda configuración incluye `botId` y, cuando corresponde a un servidor concreto, también `guildId`.

```
users ─────┬─── sessions
           ├─── api_keys
           └─── bots ─────┬─── bot_access
                          ├─── bot_identities
                          └─── guilds ─────┬─── guild_configs
                                           └─── module_settings
```

Módulos con tablas propias:

| Área             | Tablas                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| Registros        | `log_configs`, `log_entries`, `mod_logs`                                                                              |
| Moderación       | `mod_cases`, `warnings`, `user_notes`                                                                                 |
| Automatización   | `automod_rules`, `automod_filters`, `automod_honeypots`, `autopurge_channels`                                         |
| Roles            | `autoroles`, `timed_roles`, `temp_roles`, `ranks`, `reaction_role_messages`, `reaction_role_pairs`                    |
| Contenido        | `tags`, `tag_aliases`, `triggers`, `embed_messages`                                                                   |
| Bienvenidas      | `greeting_configs`, `birthdays`                                                                                       |
| Destacados       | `starboard_configs`, `starboard_posts`                                                                                |
| Fuentes externas | `feeds`, `autofeeds`, `social_subscriptions`                                                                          |
| Niveles          | `level_users`, `level_rewards`, `level_cards`                                                                         |
| Comunidad        | `suggestions`, `suggestion_votes`                                                                                     |
| Utilidades       | `reminders`, `giveaways`, `giveaway_entries`, `polls`, `poll_options`, `sticky_messages`, `highlights`, `voice_links` |
| Instancia        | `instance_settings`, `instance_limits`, `integration_credentials`, `audit_logs`, `jobs`, `media_assets`               |

Las migraciones se generan con Prisma y se aplican automáticamente durante la instalación.

## Variables de entorno

| Variable            | Descripción                                                                | Predeterminado             |
| ------------------- | -------------------------------------------------------------------------- | -------------------------- |
| `DATABASE_URL`      | Cadena de conexión a la base de datos                                      | —                          |
| `DATABASE_PROVIDER` | `sqlite`, `mysql` o `postgresql`                                           | `postgresql`               |
| `APP_URL`           | Dirección pública de la instancia                                          | `http://localhost:3000`    |
| `APP_KEY`           | Clave de cifrado para datos sensibles                                      | Generada en la instalación |
| `GITHUB_TOKEN`      | Token opcional de GitHub para subir el límite de la API de actualizaciones | —                          |
| `BETTERBOT_DEPLOY`  | Fuerza el modo de despliegue (por ejemplo `docker`)                        | Detectado automáticamente  |
| `DATA_DIR`          | Directorio de datos de la instancia                                        | `data`                     |
| `STORAGE_DIR`       | Directorio de archivos subidos                                             | `storage`                  |
| `REDIS_URL`         | Conexión a Redis (modo escalable)                                          | —                          |
| `INSTANCE_MODE`     | `lite` o `scale`                                                           | `lite`                     |

## Desarrollo

```bash
pnpm dev          # Ejecuta todas las aplicaciones en modo desarrollo
pnpm build        # Compila el proyecto
pnpm typecheck    # Verifica los tipos
pnpm test         # Ejecuta las pruebas unitarias
pnpm test:e2e     # Prueba el flujo de instalación completo
pnpm lint         # Analiza el código
```

Comandos de base de datos:

```bash
pnpm db:generate  # Genera los clientes de Prisma para los tres motores
pnpm db:migrate   # Crea una migración
pnpm db:push      # Sincroniza el esquema sin migración
pnpm db:studio    # Abre Prisma Studio
```

Prisma necesita conocer el motor antes de compilar, pero la instancia debe poder
elegirlo durante la instalación. Por eso el paquete de base de datos genera un
cliente por cada motor soportado (`postgresql`, `mysql`, `sqlite`) y la aplicación
selecciona el adecuado en tiempo de ejecución según `DATABASE_PROVIDER`.

## Estructura del proyecto

```
apps/
  web/          Interfaz web y API
  bot/          Gestión de los bots de Discord
  worker/       Tareas programadas y trabajos en segundo plano
packages/
  core/         Lógica de dominio compartida
  db/           Esquema de Prisma y acceso a datos
  discord/      Permisos, límites, automod y roles
  tagscript/    Motor de TagScript con parser y bloques
  i18n/         Traducciones
  ui/           Componentes de interfaz
```

## Despliegue

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Para producción con PostgreSQL y Redis se recomienda ejecutar los tres procesos por separado: `web`, `bot` y `worker`, cada uno con sus propias variables de entorno.

## Licencia

MIT. Consulta el archivo [LICENSE](LICENSE).
