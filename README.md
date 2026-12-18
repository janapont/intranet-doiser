# Doiser · Gestor de leads (prototipo)

Este prototipo junta en una sola herramienta todo el proceso de un lead: la entrada desde Meta, Google Ads o la web, la llamada, el cuestionario de cada servicio, la selección automática de proveedores, el envío y la factura mensual.

**Todos los datos son ficticios.** Servicios, precios, proveedores y clientes son inventados, y no hay conexión con ningún sistema real: ni la intranet, ni GoHighLevel, ni Meta, ni Google, ni Holded.

## Cómo abrirlo

Basta con abrir `index.html` en el navegador. No hace falta instalar nada ni compilar. Los cambios se guardan en el propio navegador; para volver a empezar, ve a *Ajustes → Reiniciar*.

## Qué hay dentro

| Pantalla | Para qué sirve |
|---|---|
| Inicio | Leads del mes, pendientes, importe facturable y dónde faltan proveedores. |
| Leads | Bandeja única de leads, sin importar de dónde vengan. |
| Ficha del lead | Llamar, cualificar con el cuestionario del servicio y enviar a los proveedores propuestos. |
| Nuevo lead | Simula el formulario corto que rellena el cliente (web, Meta o Google Ads). |
| Proveedores | Precio por servicio, zonas, límites, cobro y calidad. Se pueden editar. |
| Facturación | Cierre mensual, envío a Holded y cobro (simulados). |
| Ajustes | Pesos del algoritmo, automatismos y cuestionarios. |

## Algoritmo de selección

1. **Filtros obligatorios.** Para recibir el lead, el proveedor tiene que cumplir todo esto:
   - ofrece el servicio y no está pausado;
   - cubre la provincia del cliente y no la tiene excluida;
   - acepta ese tipo de cliente;
   - el número de trabajadores está dentro de su rango;
   - no tiene impagos;
   - no ha superado su límite diario ni mensual;
   - no ha recibido ya a este cliente en los últimos 90 días.
2. **Puntuación de 0 a 100.** Combina cinco criterios con pesos configurables: precio que paga, pocas invalidaciones, tasa de contratación, reparto equilibrado y prioridad. Además, suma 10 puntos a los proveedores en periodo de prueba y resta 15 a los que tienen aviso de cobro.
3. **Cuántos proveedores.** Se parte del máximo definido para el servicio. Se envía a uno menos si el lead tiene datos incompletos y a uno solo si es un particular. Solo se proponen proveedores con 35 puntos o más. Cuando no se llega al máximo, se guarda el motivo para saber dónde faltan proveedores.

## Estructura del código

```
index.html            Estructura de la página y orden de carga
css/app.css           Estilos
js/core/util.js       Utilidades (fechas, formatos, teléfonos)
js/core/store.js      Estado y operaciones de negocio  ← única pieza que cambia al conectar la base de datos real
js/engine/ingest.js   Normalización de Meta / Google / web en un lead único
js/engine/matching.js Algoritmo de selección
js/engine/billing.js  Cierre mensual y formato para Holded
js/data/*.js          Datos ficticios y generador de la demo
js/views/*.js         Pantallas
docs/integracion.md   Cómo pasar de este prototipo a producción dentro de la intranet
```

El motor (`engine/`) no depende de las pantallas ni del almacenamiento. Por eso puede reutilizarse tal cual o traducirse a PHP en el servidor.

## GoHighLevel → intranet (simulado, v0.6)

Pantalla «GoHighLevel»: el pipeline GESTOR DE LEADS con sus 8 etapas y los campos personalizados
(Provincia, Categoria, Tipo de cliente, Tamaño) y las preguntas de cada servicio. Al mover una
oportunidad a «Enviar lead a la intranet», se simula el webhook del workflow de GoHighLevel
(`js/data/ghl.js` → `D.ingest` lector `ghl`) y el lead se crea en la intranet: si trae todo, queda
en «Por enviar»; si no, con un aviso de lo que falta.

En producción: workflow de GoHighLevel con disparador «Pipeline stage changed» → acción «Webhook»
a `/gestor/api/webhook/ghl`, que crea el lead (y la fila en Contacto_Lead mientras convivan).

## Facturación automática y asistente de WhatsApp (v0.7)

- **Facturación** (`js/engine/billing.js`, `js/views/facturacion.js`): «Crear facturas y cobrar» hace lo que
  haría solo el cierre del día 1 (ajuste «Facturar y cobrar el día 1 de cada mes»): crea una factura por
  proveedor en Holded y lanza el cobro SEPA en GoCardless. Estados: En Holded → Cobrando → Cobrada / Devuelta.
  Cada factura muestra la vista previa, los leads incluidos y lo que se envía a Holded y a GoCardless.
- **Asistente de WhatsApp** (`js/engine/agente.js`): al entrar un lead de Meta, web o Google, escribe con una
  plantilla, hace las preguntas que faltan (tipo de cliente, provincia y las del servicio), envía hasta 2
  recordatorios, pasa a una persona si el cliente lo pide y, al acabar, deja resumen y puntuación y el lead
  cualificado. También hace el seguimiento a los 7 días del envío. En la ficha, «Simular cliente» hace de cliente.
  En producción: WhatsApp Cloud API + un modelo de IA para interpretar respuestas libres.
