# Stripe en Passly

## Preparar las tarifas

En Stripe, crea un producto por plan, cada uno con tres precios recurrentes activos en euros, por unidad, sin periodo de prueba, consumo medido ni impuestos añadidos al importe. Usa un intervalo de tres meses para el trimestre y de un año para el anual. Comprueba los totales en **Administración → Precios**. Estos son los importes iniciales del código. Si el panel muestra otros, usa los del panel.

| Plan    |   1 mes | 3 meses |    1 año |
| ------- | ------: | ------: | -------: |
| Juniors |  3,99 € |  9,99 € |  34,99 € |
| Plus    |  5,99 € | 14,99 € |  49,99 € |
| Teacher | 12,99 € | 34,99 € | 119,99 € |

Usa las variables de [la plantilla](../.env.example) solo en el servidor. Para una cuenta nueva necesitas una clave secreta y nueve identificadores de precio distintos del mismo entorno. El dominio HTTPS, la base de datos, el correo verificado, `AUTH_SECRET` y `CRON_SECRET` pertenecen a la [configuración de Netlify](NETLIFY.md). Mantén separados los datos y los secretos de pruebas y producción.

```dotenv
STRIPE_SECRET_KEY=
STRIPE_PRICE_JUNIORS_MONTHLY=
STRIPE_PRICE_JUNIORS_QUARTERLY=
STRIPE_PRICE_JUNIORS_ANNUAL=
STRIPE_PRICE_PLUS_MONTHLY=
STRIPE_PRICE_PLUS_QUARTERLY=
STRIPE_PRICE_PLUS_ANNUAL=
STRIPE_PRICE_TEACHER_MONTHLY=
STRIPE_PRICE_TEACHER_QUARTERLY=
STRIPE_PRICE_TEACHER_ANNUAL=
```

## Probar antes de cobrar

1. Usa una clave `sk_test_` y precios `price_` del entorno de pruebas. Deja `POLITEST_LIVE=no`. El comando opcional `npm run test:stripe:sandbox` lee el entorno local y crea y caduca nueve sesiones de [Checkout](https://docs.stripe.com/api/checkout/sessions/create) de prueba. No usa MongoDB, no introduce tarjetas y no completa compras. Compara cada total con el panel. Si la conexión se interrumpe, revisa en Stripe si quedó alguna sesión abierta.
2. Despliega en un entorno de pruebas HTTPS con base aislada y un buzón propio. En **Prices → Accept payments**, comprueba **Test mode** y confirma. Passly valida las tarifas, configura el [portal](https://docs.stripe.com/api/customer_portal/configurations/create) y registra el [webhook](https://docs.stripe.com/api/webhook_endpoints/create) en `/api/stripe/webhook`. Si falla algún paso, las ventas siguen cerradas. Para desarrollo en localhost usa Stripe CLI y su `STRIPE_WEBHOOK_SECRET`.
3. Desde una cuenta verificada prueba las [tarjetas de prueba de Stripe](https://docs.stripe.com/testing) para pago correcto, rechazo y autenticación 3D Secure. Comprueba el importe, el periodo, el retorno tras abandonar y el acceso tras pagar. Revisa que el evento firmado llegue con HTTP 200 en Stripe. Reenvíalo y comprueba que no se duplique el acceso. La redirección por sí sola no habilita el plan.
4. Prueba el descuento de Plus mensual, las facturas, el cambio de tarjeta, la cancelación al final del periodo y la reactivación. Para una renovación fallida y posterior recuperación usa las [pruebas de suscripciones](https://docs.stripe.com/billing/testing). Comprueba el aviso y el acceso desde otra sesión. Los cobros de prueba se excluyen del informe de ingresos reales.

## Abrir ventas en Netlify

1. Comprueba en Stripe que la cuenta puede cobrar y revisa los ajustes de recibos, impuestos y datos comerciales. Configura las variables anteriores **solo en producción** con `sk_live_` y los nueve precios de producción. Define `POLITEST_LIVE=yes` y despliega. El sitio requiere un dominio HTTPS propio. Las vistas previas de Netlify no admiten pagos reales.
2. En **Prices → Accept payments**, confirma que aparece **Production** y activa los pagos cuando quieras abrir ventas. Revisa el webhook y el portal en Stripe. Si cambias la clave, el dominio o los identificadores, vuelve a confirmar. El interruptor detiene nuevas compras y cambios de plan. Las suscripciones existentes siguen renovándose.
3. Revisa la conciliación diaria de Netlify a las 05:00 UTC y verifica que `failed` sea cero. Reintenta en Stripe las entregas fallidas. Los reembolsos y disputas se marcan para revisión manual en `events.requiresReview`. El informe muestra cobros brutos. Los cambios de plan mantienen el periodo y se aplican al verificar la siguiente factura. Los descuentos y cambios de precio posteriores crean o reutilizan tarifas del producto verificado, respetando los acuerdos anteriores.

## Recuperación y configuración anterior

La versión fijada es `2025-11-17.clover`. Los eventos de instantánea están en [stripeEvents](../src/lib/billing/stripe-setup.js). Passly guarda en `stripeSetup` las referencias del portal, los precios verificados y el secreto de firma cifrado, separados por entorno y dominio. La clave de cifrado depende de `AUTH_SECRET`. La exportación editorial excluye estos datos.

Si ya existe un webhook para el dominio, si restauras una copia sin esa colección o **antes de cambiar AUTH_SECRET**, configura `STRIPE_WEBHOOK_SECRET` con la firma del endpoint correcto en Stripe. Vuelve a desplegar y confirma los pagos. Verifica una entrega firmada y reenvía las pendientes. Si proporcionas `STRIPE_PORTAL_CONFIGURATION`, el portal debe permitir facturas, actualizar la tarjeta y cancelar al final del periodo, con cambios de suscripción desactivados.

Conserva `STRIPE_PRICE_ID` y `STRIPE_PRODUCT_ID` solo para contratos antiguos que dependan de ellos. La configuración anterior de producto único requiere también el portal y el secreto de firma configurados manualmente. Una lista parcial de los nueve precios bloquea las ventas.
