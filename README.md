# NexoUML — Editor web de diagramas UML

Aplicación web individual para crear, editar, guardar y exportar diagramas de componentes UML. Usa HTML, CSS, JavaScript y SVG nativo en el navegador, Node.js/Express y MySQL. No requiere React, Docker ni otro motor de base de datos.

## 1. Requisitos

- Node.js 20 o superior y npm.
- MySQL 8.x en ejecución, con el esquema `uml_editor` y las tablas `usuarios` y `diagramas` ya creadas.
- Visual Studio Code y navegador actualizado (Chrome, Edge o Firefox).

Si aún no existe el esquema, ejecutar `database/schema.sql` en Workbench. Si actualizas desde 1.1, detén el servidor y respalda la base en Workbench (Server > Data Export). Ejecuta una vez `database/migracion_1_2.sql` sobre `uml_editor` antes de iniciar la nueva versión. El script sustituye la unicidad global por una columna generada `correo_activo` con índice único. No elimina registros. Si instalas desde cero, basta con `database/schema.sql`. El servidor crea automáticamente una tabla auxiliar `sessions` para persistir las sesiones. La cuenta de MySQL configurada debe tener permisos sobre el esquema para crear esta tabla y leer/escribir las tres tablas. Para desarrollo local se puede utilizar la conexión de Workbench; para despliegue utilizar una cuenta de aplicación con permisos mínimos, no root.

## 2. Instalación en Windows / PowerShell (terminal de VS Code)

1. Extraer el ZIP y abrir la carpeta `NexoUML` con Archivo > Abrir carpeta. En esa carpeta está `package.json`.
2. Abrir Terminal > Nueva terminal y ejecutar:

```powershell
node -v
npm -v
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Si ya tienes una instalación anterior, puedes copiar su archivo `.env` a esta carpeta en lugar de crearlo de nuevo. Conserva la misma base de datos `uml_editor` y la clave de sesión. Detén el servidor anterior antes de iniciar este. Si PowerShell bloquea `npm.ps1`, usar `npm.cmd install`, `npm.cmd run dev` y `npm.cmd test`.

3. Abrir el archivo `.env` desde VS Code y ajustar:

```dotenv
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=TU_CONTRASEÑA_DE_MYSQL
DB_NAME=uml_editor
SESSION_SECRET=PEGA_AQUI_EL_SECRETO_GENERADO
NODE_ENV=development
COOKIE_SECURE=false
```

La contraseña es la de la cuenta de MySQL (no una contraseña del sistema web). Si tu contraseña incluye `#` o espacios, colócala entre comillas. Si no tiene contraseña, deja el valor vacío. Ajusta el puerto y usuario si tu conexión usa otros valores. No subir `.env` a GitHub.

4. Con MySQL ejecutándose, iniciar:

```powershell
npm run dev
```

Abrir http://localhost:3000 en el navegador. No abrir directamente los HTML con Live Server; las páginas requieren la API del servidor. Para detener el servidor, Ctrl+C. También existe `npm start` sin reinicio automático.

## 3. Uso

- Registrar una cuenta con nombre, apellido, correo y una contraseña de 15 a 128 caracteres. La contraseña se hashea con Argon2id en el servidor antes de insertarla en MySQL.
- Crear un diagrama desde el perfil e introducir un nombre.
- Elegir un elemento en la barra izquierda y hacer clic en el lienzo. Para colocar un puerto o interfaz asociados, hacer clic cerca de un borde del componente; también se puede cambiar el componente asociado en Propiedades.
- Arrastrar elementos desde la paleta o seleccionar y colocar. Las interfaces nacen sin etiqueta y su punta azul permite asociarlas a un componente. Elegir una relación, origen y destino. Las reglas de UML se comparten entre el editor y la API.
- Arrastrar elementos, modificar nombre, color y dimensiones según corresponda. Haz doble clic en un elemento o relación para abrir el editor rápido de texto; el panel lateral sigue disponible. Los elementos asociados se desplazan con su componente.
- Guardar con el botón Guardar o Ctrl+S. El título también se puede modificar. El sistema avisa si hay cambios pendientes al abandonar el editor. El guardado es manual.
- Exportar desde el selector superior a PNG, JPG o PDF. PDF usa una imagen de alta resolución ajustada a una página A4. La imagen se genera a partir de todo el diagrama, no solo la parte visible.
- Desde el perfil se pueden buscar, abrir y eliminar diagramas. En Mi cuenta se puede eliminar lógicamente la cuenta previa confirmación de contraseña. Puedes registrar una cuenta nueva con el mismo correo sin recuperar los diagramas previos.

## 4. Estructura

```
NexoUML/
  database/schema.sql
  public/
    index.html        Registro e inicio de sesión
    perfil.html       Mis diagramas y mi cuenta
    editor.html       Lienzo y herramientas UML
    css/styles.css
    js/common.js      Cliente API y sesión
    js/auth.js
    js/profile.js
    js/editor.js      Editor SVG, historial y exportación
    js/uml-rules.js   Reglas UML compartidas
  src/
    server.js         API Express, MySQL, sesiones y autenticación
    validation.js     Validación de entradas y diagramas
  tests/validation.test.js
  .env.example
  .gitignore
  package.json
  README.md
```

## 5. Comprobaciones

```powershell
npm test
```

19 pruebas unitarias de validación, ejecutadas de nuevo al integrar este ZIP. Además, se verificaron el registro con datos inválidos, el doble clic sobre un componente y una relación, la edición, deshacer/rehacer y el guardado mediante una API simulada en Chromium. El editor actualizado fue probado en Chromium sin conexión, con HTML y scripts locales y una API simulada: arrastre de componentes, etiqueta vacía, asociación por punta, ensamblaje, dependencia, rechazo de duplicados, guardado y generación PNG/JPG. No fue posible instalar los paquetes npm ni probar el servidor con MySQL real en el entorno de creación del ZIP. El PDF mediante jsPDF y la conexión real con MySQL quedan pendientes de prueba local. El archivo no contiene `node_modules` ni `package-lock.json`; `npm install` generará ambos.

Prueba de integración recomendada en tu equipo:

1. Registrar una cuenta, cerrar sesión e iniciar sesión otra vez.
2. Crear un diagrama, agregar dos componentes, interfaces y una dependencia. Guardar, volver al perfil y reabrir; debe conservarse el contenido.
3. Descargar los tres formatos y abrirlos.
4. Crear otra cuenta; comprobar que no aparece el diagrama anterior. Si se intenta abrir su URL directamente, debe aparecer un error de diagrama no encontrado.
5. Eliminar un diagrama y una cuenta de prueba. En Workbench:

```sql
USE uml_editor;
SELECT id,nombre,apellido,correo,fecha_eliminacion FROM usuarios;
SELECT id,usuario_id,nombre,fecha_eliminacion FROM diagramas;
SHOW TABLES;
```

Los registros eliminados deben conservar su fecha de eliminación. Los correos de cuentas eliminadas se pueden reutilizar en una cuenta nueva con otro ID. Eliminar una cuenta bloquea el acceso a todos sus diagramas sin borrar sus registros.

## 6. Alcance y seguridad

- Consultas parametrizadas, verificación de propiedad de cada diagrama, validación de entradas, Argon2id, sesiones persistentes con cookies HttpOnly/SameSite, renovación de sesión al autenticar, token CSRF, límite de intentos y cabeceras Helmet.
- El entorno de desarrollo usa HTTP local. En producción se requiere HTTPS (`NODE_ENV=production` activa cookies Secure); si hay un proxy inverso de confianza, configurar `TRUST_PROXY=1` según la topología.
- No incluye recuperación de contraseñas, colaboración, roles ni un validador integral del metamodelo UML. Las relaciones se trazan mediante líneas rectas, sin ruteo automático. La aplicación está orientada a escritorio.

## 7. Errores comunes

- `ECONNREFUSED`: iniciar MySQL y revisar DB_HOST / DB_PORT.
- `ER_ACCESS_DENIED_ERROR`: revisar usuario, contraseña y permisos en `.env`.
- `ER_BAD_DB_ERROR` / `ER_NO_SUCH_TABLE`: verificar el esquema y las tablas en Workbench.
- `EADDRINUSE`: cambiar PORT en `.env` y abrir el puerto correspondiente.
- Error de Argon2 durante instalación: comprobar Node.js 20+ y arquitectura compatible. En caso de compilación nativa en Windows puede ser necesario instalar las herramientas de compilación de C++; no se recomienda sustituir el hash por SHA2.

## Reglas de la actualización NexoUML

- Dependencia, asociación y realización de componente entre componentes diferentes. Anotación entre una nota y un elemento UML.
- Ensamblaje entre interfaz provista y requerida de componentes diferentes, con nombres iguales si ambos se especifican. El editor usa una ocurrencia gráfica por ensamblaje; se puede agregar otra interfaz para representar otra conexión. No valida firmas de operación ni tipos de interfaz.
- Los puertos se colocan en el borde de componentes. Las interfaces pueden quedar sueltas como borrador guardable; para exportar deben estar asociadas. Esta versión no modela interfaces dependientes de puertos ni partes internas, por lo que se retiró la delegación de la paleta.
- No se prohíben diferentes relaciones entre el mismo par de componentes. Se rechazan duplicados del mismo tipo y dirección (o en ambos sentidos si la relación es simétrica).
- Los diagramas anteriores no se borran. Si contienen relaciones que ya no se admiten o puertos sueltos, el editor avisa y permite corregirlos antes de guardar o exportar.
- Se desactiva el autocompletado en todos los campos de acceso y registro como sugerencia al navegador y a gestores comunes. Las extensiones pueden ignorarlo; en ese caso se configura la extensión en el navegador.

Referencias: https://www.omg.org/spec/UML/2.5.1/ y https://www.uml-diagrams.org/component-diagrams-reference.html.


## Actualización 1.2.0

- El correo es único solo para cuentas activas. Los usuarios eliminados conservan su ID; un nuevo registro recibe otro ID, sin acceso a los diagramas anteriores. No hay verificación de propiedad por correo en esta aplicación local.
- Validación compartida cliente/servidor: nombres Unicode sin números, hasta 100 caracteres, con espacios, guiones, puntos y apóstrofos; correo convencional ASCII; contraseña nueva de 15–128 caracteres (las cuentas existentes pueden iniciar sesión con su contraseña anterior).
- Formulario sin avisos nativos de validación, con mensajes propios y atributos para desalentar el autocompletado de extensiones. Las extensiones pueden ignorar estos atributos; desactivar sus sugerencias en localhost si persisten.
- Doble clic en un elemento o relación: editar etiqueta, aplicar o cancelar. Deshacer/rehacer y restricciones UML se mantienen.
- Referencias: OWASP Input Validation y Authentication Cheat Sheets, W3C Personal Names Around the World, NIST SP 800-63B-4, MySQL 8.0 Reference Manual (generated columns / unique indexes). La aplicación no pretende certificar cumplimiento integral con estos estándares.


### Verificación local de la migración

1. Ejecuta `database/migracion_1_2.sql` con el servidor detenido. En `SHOW INDEX` comprueba que `uq_usuarios_correo_activo` tenga `Non_unique = 0` y que no exista un índice único sobre `correo` directamente.
2. Registra una cuenta con un correo libre y crea un diagrama. Intenta registrar el mismo correo mientras la cuenta está activa: debe rechazarse.
3. Elimina la cuenta desde el perfil, confirma su contraseña y regístrate de nuevo con el mismo correo. El perfil nuevo debe estar vacío.
4. Consulta `SELECT id, correo, fecha_eliminacion, correo_activo FROM usuarios ORDER BY id;`. Deben aparecer dos IDs diferentes; solo el activo tiene `correo_activo` no nulo.
5. Comprueba el doble clic, guardado y exportación a PDF desde el editor. La migración y el servidor real con MySQL no fueron ejecutados en el entorno de empaquetado.

Referencias consultadas:
- https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- https://www.w3.org/International/questions/qa-personal-names
- https://pages.nist.gov/800-63-4/sp800-63b/authenticators/
- https://dev.mysql.com/doc/refman/8.0/en/create-table-generated-columns.html
- https://dev.mysql.com/doc/refman/8.0/en/create-index.html
