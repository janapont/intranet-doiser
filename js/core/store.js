// Estado de la aplicación y operaciones de negocio.
// La capa de datos está aislada aquí: en producción, estas funciones llamarían a la API
// de la intranet (PHP + MySQL) en lugar de guardar en el navegador.
window.D = window.D || {};

D.ESTADOS = {
  nuevo: { label: 'Nuevo', color: 'azul', desc: 'Pendiente de primera llamada' },
  no_contesta: { label: 'No contesta', color: 'rojo', desc: 'Llamado sin respuesta; se reintenta' },
  pendiente: { label: 'Llamar más tarde', color: 'ambar', desc: 'El cliente pidió que se le llame luego' },
  cualificado: { label: 'Cualificado', color: 'violeta', desc: 'Datos completos, listo para asignar' },
  enviado: { label: 'Enviado', color: 'verde', desc: 'Enviado a proveedores' },
  invalido: { label: 'Inválido', color: 'gris', desc: 'Descartado' }
};
D.RESULTADOS_LLAMADA = { ok: 'Contactado', no_contesta: 'No contesta', mas_tarde: 'Pide que se le llame más tarde', invalido: 'Inválido' };
D.MOTIVOS_INVALIDO = ['Datos incorrectos', 'No necesita el servicio', 'No localizado', 'Duplicado', 'Sin proveedor disponible', 'Es un proveedor, no un cliente'];
D.MAX_INTENTOS = 3;

D.store = (function () {
  const KEY = 'doiser-gestor-demo-v5';
  let state = null;

  function vacio() {
    return {
      version: 1,
      servicios: D.u.copia(D.SEED_SERVICIOS),
      proveedores: D.u.copia(D.SEED_PROVEEDORES),
      pesos: D.u.copia(D.SEED_PESOS),
      config: { modoAuto: false, whatsapp: true, waBienvenida: true, cierreAuto: true, agente: true, via: 'ghl', usuario: 'Admin' },
      leads: [], facturas: [],
      seq: { lead: 1000, factura: 0 }
    };
  }

  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* sin almacenamiento: la demo funciona en memoria */ }
  }

  function cargar() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { state = JSON.parse(raw); if (!state.ghl) { D.ghl.generar(state); guardar(); } return state; }
    } catch (e) { /* ignorado */ }
    return reiniciar();
  }

  function reiniciar() {
    state = vacio();
    D.demo.generar(state);
    D.ghl.generar(state);
    D.agente.demo(state);
    guardar();
    return state;
  }

  return {
    cargar, guardar, reiniciar,
    get: () => state,
    lead: id => state.leads.find(l => l.id === id),
    proveedor: id => state.proveedores.find(p => p.id === id),
    servicio: id => state.servicios.find(s => s.id === id)
  };
})();

// Operaciones de negocio sobre un lead.
D.ops = (function () {
  const u = D.u;
  const st = () => D.store.get();
  const log = (lead, texto) => lead.historial.push({ fecha: new Date().toISOString(), texto, usuario: st().config.usuario });

  function textoWhatsApp(lead, intento) {
    const s = D.store.servicio(lead.servicio);
    const serv = s ? s.nombre.toLowerCase() : 'el servicio que solicitaste';
    if (intento === 1) return `Hola ${lead.contacto.nombre}, soy de Doiser. Te hemos llamado por tu solicitud de ${serv} y no hemos podido hablar contigo. ¿Cuándo te va bien que te llamemos?`;
    if (intento === 2) return `Hola ${lead.contacto.nombre}, seguimos con tu solicitud de ${serv}. Responde a este mensaje con la hora que prefieras y te llamamos.`;
    return `Hola ${lead.contacto.nombre}, como no hemos podido contactar contigo cerramos tu solicitud de ${serv}. Si aún lo necesitas, responde a este mensaje y la reabrimos.`;
  }

  function registrarLlamada(lead, resultado, nota, extra = {}) {
    lead.llamadas.push({ fecha: new Date().toISOString(), resultado, nota: nota || '', usuario: st().config.usuario });
    log(lead, `Llamada: ${D.RESULTADOS_LLAMADA[resultado]}${nota ? ' — ' + nota : ''}`);
    if (resultado === 'no_contesta') {
      lead.intentos = (lead.intentos || 0) + 1;
      if (st().config.whatsapp) {
        lead.mensajes.push({ fecha: new Date().toISOString(), canal: 'whatsapp', plantilla: 'no_contesta_' + Math.min(lead.intentos, 3), texto: textoWhatsApp(lead, Math.min(lead.intentos, 3)) });
        log(lead, `WhatsApp automático enviado (plantilla no_contesta_${Math.min(lead.intentos, 3)})`);
      }
      if (lead.intentos >= D.MAX_INTENTOS) { invalidar(lead, 'No localizado'); }
      else lead.estado = 'no_contesta';
    } else if (resultado === 'mas_tarde') {
      lead.estado = 'pendiente';
      lead.rellamar = extra.rellamar || '';
    } else if (resultado === 'ok') {
      if (['nuevo', 'no_contesta', 'pendiente'].includes(lead.estado)) lead.estado = 'nuevo';
      lead.contactado = true;
    } else if (resultado === 'invalido') {
      invalidar(lead, extra.motivo || 'Datos incorrectos');
    }
    D.store.guardar();
  }

  function invalidar(lead, motivo) {
    lead.estado = 'invalido'; lead.motivoInvalido = motivo;
    log(lead, 'Marcado como inválido: ' + motivo);
    D.store.guardar();
  }

  function reabrir(lead) {
    lead.estado = 'nuevo'; lead.motivoInvalido = ''; lead.intentos = 0;
    log(lead, 'Reabierto');
    D.store.guardar();
  }

  // Guarda los datos del cuestionario. Si no falta nada, pasa a "cualificado".
  function guardarDatos(lead, datos) {
    Object.assign(lead.contacto, datos.contacto || {});
    Object.assign(lead.empresa, datos.empresa || {});
    if (datos.servicio && datos.servicio !== lead.servicio) { log(lead, `Servicio cambiado a ${D.store.servicio(datos.servicio).nombre}`); lead.servicio = datos.servicio; }
    lead.respuestas = Object.assign({}, lead.respuestas, datos.respuestas || {});
    if (datos.comentario !== undefined) lead.comentario = datos.comentario;
    lead.contacto.telefono = u.telefono(lead.contacto.telefono);
    lead.autoCampos = [];
    const s = D.store.servicio(lead.servicio);
    const faltan = D.matching.faltanObligatorios(lead, s);
    const contactado = lead.contactado || lead.llamadas.some(c => c.resultado === 'ok');
    if (!faltan.length && contactado && ['nuevo', 'no_contesta', 'pendiente'].includes(lead.estado)) {
      lead.estado = 'cualificado'; lead.cualificado = new Date().toISOString();
      log(lead, 'Cualificado: datos completos');
    } else log(lead, 'Datos actualizados');
    D.store.guardar();
    return faltan;
  }

  // Envía el lead a los proveedores indicados. Se puede enviar a uno que el algoritmo descarta:
  // queda registrado con el aviso. Si el lead ya estaba enviado, añade los nuevos.
  function enviar(lead, ids) {
    const ev = D.matching.evaluar(lead, st());
    const ahora = new Date().toISOString();
    const enviados = [];
    for (const pid of ids) {
      if (lead.envios.some(e => e.proveedorId === pid && e.estado === 'enviado')) continue;
      const p = D.store.proveedor(pid); if (!p) continue;
      const c = ev.candidatos.find(x => x.p.id === pid);
      const cfg = p.servicios.find(x => x.s === lead.servicio);
      const precio = p.estado === 'prueba' ? 0 : (cfg ? cfg.cpl : (ev.servicio?.cplRef || 0));
      const aviso = D.ops.avisoProveedor(ev, pid);
      lead.envios.push({ proveedorId: pid, precio, puntos: c ? c.puntos : null, aviso, fecha: ahora, estado: 'enviado', canal: p.entrega, facturaId: null });
      enviados.push(p);
    }
    if (!enviados.length) return [];
    const activos = lead.envios.filter(e => e.estado === 'enviado').length;
    const s = ev.servicio;
    lead.motivoNoTriple = s && activos < s.maxProveedores ? (ev.motivoNoTriple || 'Decisión del comercial') : '';
    const yaEnviado = lead.estado === 'enviado';
    lead.estado = 'enviado';
    log(lead, `${yaEnviado ? 'Añadido' : 'Enviado a'} ${enviados.map(p => p.nombre).join(', ')}`);
    D.store.guardar();
    return enviados;
  }

  // Motivo por el que el algoritmo no recomienda a un proveedor ('' si encaja).
  function avisoProveedor(ev, pid) {
    const c = ev.candidatos.find(x => x.p.id === pid);
    if (c) return c.puntos < ev.umbral ? `Puntuación baja (${c.puntos})` : '';
    const x = ev.excluidos.find(x => x.p.id === pid);
    return x ? x.motivo : 'No ofrece este servicio';
  }

  // Quita un envío que no se ha facturado (no se cobra).
  function anularEnvio(lead, pid) {
    const e = lead.envios.find(x => x.proveedorId === pid && x.estado === 'enviado');
    if (!e || e.facturaId) return false;
    e.estado = 'anulado';
    log(lead, `Quitado ${D.store.proveedor(pid).nombre}`);
    if (!lead.envios.some(x => x.estado === 'enviado')) lead.estado = 'cualificado';
    D.store.guardar();
    return true;
  }

  // Primer WhatsApp al entrar el lead (texto provisional, pendiente de definir).
  function bienvenida(lead, opts = {}) {
    if (!opts.historico && D.agente.iniciar(lead)) return;
    if (!st().config.waBienvenida || !u.telefonoValido(lead.contacto.telefono)) return;
    const s = D.store.servicio(lead.servicio);
    lead.mensajes.push({
      fecha: lead.creado, canal: 'whatsapp', plantilla: 'bienvenida',
      texto: `Hola ${lead.contacto.nombre}, hemos recibido tu solicitud${s ? ' de ' + s.nombre.toLowerCase() : ''} en Doiser. Un asesor te llamará en breve.`
    });
    lead.historial.push({ fecha: lead.creado, texto: 'WhatsApp de bienvenida enviado' });
  }

  // Simulación de la transcripción de la llamada y extracción de datos.
  // En producción: grabación → voz a texto → IA que rellena el cuestionario.
  function transcribir(lead) {
    const s = D.store.servicio(lead.servicio);
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const tipo = lead.empresa.tipoCliente || pick(s.tiposCliente);
    const prov = lead.empresa.provincia || pick(['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Málaga', 'Zaragoza', 'Alicante']);
    const empresa = lead.empresa.nombre || (tipo === 'Particular' ? '' : pick(D.NEGOCIOS));
    const lineas = [
      ['Asesor', `Hola, ¿hablo con ${lead.contacto.nombre}? Le llamo de Doiser por su solicitud de ${s.nombre.toLowerCase()}.`],
      ['Cliente', 'Sí, soy yo, dígame.'],
      ['Asesor', '¿Lo necesita como autónomo o para una empresa? ¿Y de dónde es?'],
      ['Cliente', `${tipo === 'Empresa' ? `Es para la empresa, ${empresa}` : tipo === 'Autónomo' ? 'Soy autónomo' : 'Es para mí, particular'}. Estamos en ${prov}.`]
    ];
    const respuestas = {};
    for (const q of s.preguntas) {
      const v = lead.respuestas[q.id] !== undefined && lead.respuestas[q.id] !== '' ? lead.respuestas[q.id] : D.demo.respuestaAleatoria(Math.random, q, tipo);
      respuestas[q.id] = v;
      lineas.push(['Asesor', q.label.replace(/^¿?/, '¿').replace(/\??$/, '?')], ['Cliente', String(v)]);
    }
    lineas.push(['Asesor', 'Perfecto. Le pondremos en contacto con las empresas que mejor encajan. Le llamarán hoy o mañana.']);
    lead.transcripcion = lineas;
    lead.autoCampos = ['e.tipoCliente', 'e.provincia', ...(empresa && !lead.empresa.nombre ? ['e.nombre'] : []), ...Object.keys(respuestas).map(k => 'r.' + k)];
    Object.assign(lead.empresa, { tipoCliente: tipo, provincia: prov, nombre: empresa });
    lead.respuestas = Object.assign({}, lead.respuestas, respuestas);
    log(lead, 'Llamada transcrita: cuestionario rellenado automáticamente');
    D.store.guardar();
  }

  // El proveedor rechaza el lead (no se le factura).
  function invalidarEnvio(lead, pid, motivo) {
    const e = lead.envios.find(x => x.proveedorId === pid && x.estado === 'enviado');
    if (!e || e.facturaId) return false;
    e.estado = 'invalidado'; e.motivo = motivo;
    log(lead, `${D.store.proveedor(pid).nombre} invalida el lead: ${motivo}`);
    D.store.guardar();
    return true;
  }

  // Mensaje que recibiría el proveedor.
  function mensajeProveedor(lead, p) {
    const s = D.store.servicio(lead.servicio);
    const resp = s.preguntas.filter(q => lead.respuestas[q.id] !== undefined && lead.respuestas[q.id] !== '')
      .map(q => ({ pregunta: q.label, respuesta: lead.respuestas[q.id] }));
    if (p.entrega === 'email') {
      return {
        tipo: 'email', para: p.email, asunto: `Nuevo cliente Doiser: ${s.nombre} en ${lead.empresa.provincia}`,
        cuerpo: [
          `Hola ${p.nombre},`, '', `Te pasamos un cliente interesado en ${s.nombre}. Ya está informado de que le llamaréis.`, '',
          `Nombre: ${lead.contacto.nombre} ${lead.contacto.apellidos}`, `Teléfono: ${lead.contacto.telefono}`, `Email: ${lead.contacto.email}`,
          `Empresa: ${lead.empresa.nombre || '—'} (${lead.empresa.tipoCliente})`, `Zona: ${lead.empresa.poblacion ? lead.empresa.poblacion + ', ' : ''}${lead.empresa.provincia}`, '',
          ...resp.map(r => `${r.pregunta}: ${r.respuesta}`), '', lead.comentario ? `Comentario: ${lead.comentario}` : '',
          'Si el contacto no es válido, puedes invalidarlo desde tu área de proveedor en 7 días.'
        ].join('\n')
      };
    }
    return {
      tipo: p.entrega, para: p.entrega === 'webhook' ? 'https://crm.' + p.email.split('@')[1] + '/webhooks/doiser' : p.email,
      json: {
        lead_id: lead.id, servicio: s.nombre, fecha: new Date().toISOString(),
        contacto: lead.contacto, empresa: lead.empresa, respuestas: lead.respuestas, comentario: lead.comentario
      }
    };
  }

  // Una oportunidad de GoHighLevel llega a «Enviar lead a la intranet»: se crea el lead.
  // Si trae todo lo necesario queda listo para enviar a proveedores; si no, se avisa de lo que falta.
  function desdeGHL(op) {
    const lead = D.ingest.recibir('ghl', D.ghl.payload(op, st()), st());
    lead.responsable = st().config.usuario;
    const s = D.store.servicio(lead.servicio);
    const faltan = s ? D.matching.faltanObligatorios(lead, s) : ['Servicio'];
    if (!faltan.length) {
      lead.estado = 'cualificado'; lead.cualificado = lead.creado;
      log(lead, 'Cualificado en GoHighLevel: pasa directo a la selección de proveedores');
    } else {
      lead.avisos = (lead.avisos || []).concat('Falta: ' + faltan.join(', '));
      log(lead, 'Llega de GoHighLevel con datos pendientes: ' + faltan.join(', '));
    }
    st().leads.unshift(lead);
    op.intranetId = lead.id;
    op.pasado = lead.creado;
    st().ghl.enviados = (st().ghl.enviados || 0) + 1;
    D.store.guardar();
    return { lead, faltan };
  }

  return { desdeGHL, registrarLlamada, invalidar, reabrir, guardarDatos, enviar, avisoProveedor, anularEnvio, invalidarEnvio, bienvenida, transcribir, mensajeProveedor, textoWhatsApp };
})();
