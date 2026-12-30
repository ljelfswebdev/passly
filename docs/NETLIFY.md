# Lanzamiento de Passly en Netlify

## Preparación

1. Conecta el repositorio y selecciona la rama de producción. El archivo `netlify.toml` fija Node 22, `npm run build`, la salida `.next` y los dos horarios diarios. Utiliza el [adaptador de Next.js](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) de Netlify.
2. Elige el dominio principal HTTPS y redirige el alternativo. Define `NEXT_PUBLIC_SITE_URL` con el origen principal, sin ruta. Debe estar disponible al compilar y al ejecutar las funciones. Vuelve a compilar si cambia. El contexto de Netlify queda incorporado en la compilación. No simules `VERCEL_ENV` ni definas `PASSLY_NETLIFY_CONTEXT` a mano.
3. Configura las [variables del entorno](https://docs.netlify.com/build/functions/environment-variables/) en Netlify. Separa producción y pruebas. Usa `.env.example` como inventario. No subas `.env.local`. Pon los secretos solo en el servidor y comprueba que las funciones tengan acceso a ellos.
4. Comprueba `MONGODB_URI`, `POLITEST_DATABASE`, TLS y la conexión desde Netlify. Conserva el origen de los datos y las credenciales privadas de Cloudinary para el audio. Verifica la carpeta configurada. Confirma que hay un administrador activo y verificado. Elige `ADMIN_PATH`, dos secretos independientes de al menos 32 caracteres para `AUTH_SECRET` y `CRON_SECRET`, y un destinatario de alertas. No copies `SEED_ADMIN_*`, cuentas de prueba, `PASSLY_TEST_REGISTRATION_ORIGIN` ni `RESEND_TEST_RECIPIENT`.
5. Mantén privados los despliegues de prueba. Las vistas previas, las ramas y los hosts `.netlify.app` requieren `SITE_ACCESS_SHA256`. Utiliza credenciales y datos aislados. Para abrir el dominio principal, retira el hash y desactiva `SITE_ACCESS_REQUIRED` y `PASSLY_MAINTENANCE`. No habilites los modos de demostración ni el almacenamiento en memoria en producción.

## Antes de aceptar altas o pagos

- Revisa en **Pages** el aviso general, el acceso a clases, el aviso legal, la privacidad, las condiciones y las cookies. Publica los datos del responsable y el alojamiento real. Confirma el uso escolar, el tratamiento de datos y la política comercial con el responsable del sitio.
- Verifica el remitente de Resend y configura los buzones de **Forms**, incluido el de derechos de privacidad. Prueba registro, activación, recuperación, avisos de equipo, entrega, lectura y reintento. Las cuentas de prueba sin verificar pasan por la recuperación de contraseña.
- Sigue [la guía de Stripe](STRIPE.md) para el producto, los precios, el portal, los eventos y la conciliación. Prueba Juniors, Plus y Teacher con claves de prueba y una base aislada. El webhook es `/api/stripe/webhook`. Para cobrar hacen falta las claves de producción, `POLITEST_LIVE=yes` y la activación en **Prices**. Comprueba la compra y el acceso desde otra sesión.
- Prueba la reproducción y el avance de un simulacro de escucha largo, la subida de imágenes, la descarga íntegra desde **Settings**, la validación de la copia y una restauración aislada. El catálogo completo puede superar la capacidad de una respuesta HTTP del alojamiento. Mantén una copia recuperable de Atlas y de los archivos de Cloudinary.
- En un entorno con la configuración final, ejecuta `npm run db:check` y `NODE_ENV=production npm run check:launch`. El segundo revisa las grabaciones privadas. La configuración del portátil puede diferir de la de Netlify.

## Cambio y seguimiento

- Comprueba en Netlify las [funciones programadas](https://docs.netlify.com/build/functions/scheduled-functions/). `billing-reconcile` llama a `/api/billing/reconcile` a las 05:00 UTC y `marketing-daily` llama a `/api/marketing/daily` a las 07:00 UTC. La variable de Netlify `URL` debe tener el mismo origen que `NEXT_PUBLIC_SITE_URL`. Verifica el resultado y la duración con datos de prueba. No deben ejecutarse dos programadores contra la misma base. Retira las tareas y el webhook antiguos al cambiar de proveedor.
- En GitHub, configura la variable de repositorio `PASSLY_MONITOR_URL` con el nuevo origen. Ejecuta el flujo **Passly public checks** y confirma la página principal, el mapa del sitio, las cabeceras y la navegación por nivel.
- En **Marketing** comprueba el presupuesto, los permisos, `PASSLY_MARKETING_OPENAI_KEY`, `PASSLY_INSTAGRAM_USER_ID` y `PASSLY_INSTAGRAM_TOKEN`. Preparar un borrador no lo publica. Revisa las piezas antes de autorizar la publicación.
- Para una incidencia, detén las ventas nuevas y el marketing. Si hace falta, activa `PASSLY_MAINTENANCE=1` y vuelve a desplegar. La ruta firmada de Stripe permanece disponible. Tras recuperar el servicio, comprueba los eventos pendientes, las entregas y la conciliación.
