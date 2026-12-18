// Asistente de WhatsApp: escribe al lead nada más entrar, le hace las preguntas de su servicio
// y deja el cuestionario relleno, con un resumen y una puntuación.
// En producción: plantilla aprobada por Meta (WhatsApp Cloud API) + un modelo de IA que interpreta
// las respuestas libres. Aquí la interpretación es por reglas y el cliente se simula desde la ficha.
window.D = window.D || {};
D.agente = (function () {
  const u = D.u;
  const st = () => D.store.get();
  const MAX_PREGUNTAS = 6, MAX_RECORDATORIOS = 2;
  const ESTADOS = {
    esperando: ['Esperando respuesta', 'blue'], conversando: ['Conversando', 'violet'], completado: ['Completado', 'green'],
    humano: ['Pide una persona', 'amber'], sin_respuesta: ['Sin respuesta', 'grey']
  };

  const log = (l, texto) => l.historial.push({ fecha: new Date().toISOString(), texto });
  function decir(l, de, texto, plantilla) { l.chat.push({ de, texto, fecha: new Date().toISOString(), plantilla: plantilla || '' }); }

  // Preguntas que faltan, en orden: tipo de cliente, provincia y las del servicio (obligatorias primero).
  function pendientes(l) {
    const s = D.store.servicio(l.servicio);
    const qs = [];
    if (!l.empresa.tipoCliente) qs.push({ id: 'tipoCliente', campo: 'e.tipoCliente', label: '¿Es para tu empresa, eres autónomo o es para ti como particular?', tipo: 'tipo', opciones: s ? s.tiposCliente : D.TIPOS_CLIENTE });
    if (!l.empresa.provincia) qs.push({ id: 'provincia', campo: 'e.provincia', label: '¿En qué provincia estáis?', tipo: 'provincia' });
    if (s) {
      const orden = s.preguntas.filter(q => q.obligatorio).concat(s.preguntas.filter(q => !q.obligatorio));
      for (const q of orden) {
        const v = l.respuestas[q.id];
        if (v === undefined || v === '' || v === null) qs.push(Object.assign({ campo: 'r.' + q.id }, q));
      }
    }
    return qs.slice(0, MAX_PREGUNTAS);
  }

  // Solo cuando WhatsApp va directo (fase 2); en la fase 1 los WhatsApp salen de GoHighLevel.
  function iniciar(l, forzar) {
    if (!forzar && (st().config.via !== 'directo' || st().config.agente === false)) return false;
    if (!u.telefonoValido(l.contacto.telefono)) return false;
    const s = D.store.servicio(l.servicio);
    l.chat = [];
    l.agente = { estado: 'esperando', recordatorios: 0, pregunta: null, inicio: new Date().toISOString() };
    decir(l, 'doiser', `Hola ${l.contacto.nombre} 👋 Soy el asistente de Doiser. Hemos recibido tu solicitud${s ? ' de ' + s.nombre.toLowerCase() : ''}. ¿Te hago unas preguntas rápidas para buscarte las mejores opciones?`, 'cualificacion_inicio');
    log(l, 'WhatsApp: el asistente inicia la conversación (plantilla cualificacion_inicio)');
    return true;
  }

  function preguntar(l) {
    const q = pendientes(l)[0];
    if (!q) return cerrar(l);
    l.agente.pregunta = q.id;
    const ops = q.tipo === 'select' || q.tipo === 'tipo' ? `\n${q.opciones.map(o => '· ' + o).join('\n')}` : '';
    decir(l, 'doiser', q.label.replace(/^¿?/, '¿').replace(/\??$/, '?') + ops);
  }

  // Interpreta una respuesta libre para una pregunta. null si no se entiende.
  function interpretar(q, texto) {
    const n = u.norm(texto);
    if (q.tipo === 'number') { const m = n.match(/\d+/); return m ? Number(m[0]) : (/\b(solo|yo solo|nadie)\b/.test(n) ? 1 : null); }
    if (q.tipo === 'tipo') {
      if (/autonom/.test(n)) return 'Autónomo';
      if (/empresa|sociedad|\bsl\b|\bsa\b|negocio/.test(n)) return 'Empresa';
      if (/particular|para mi|personal/.test(n)) return 'Particular';
      return null;
    }
    if (q.tipo === 'provincia') return D.PROVINCIAS.slice().sort((a, b) => b.length - a.length).find(p => n.includes(u.norm(p))) || null;
    if (q.tipo === 'select') {
      const exacta = q.opciones.find(o => n === u.norm(o)) || q.opciones.find(o => n.includes(u.norm(o)) || u.norm(o).includes(n) && n.length > 2);
      if (exacta) return exacta;
      if (/^(si|sí|claro|vale)\b/.test(n)) return q.opciones.find(o => /^s[ií]/i.test(o)) || null;
      if (/^no\b/.test(n)) return q.opciones.find(o => /^no\b/i.test(o)) || null;
      return null;
    }
    return texto.trim() || null;
  }

  function guardar(l, q, v) {
    if (q.id === 'tipoCliente') l.empresa.tipoCliente = v;
    else if (q.id === 'provincia') l.empresa.provincia = v;
    else l.respuestas[q.id] = v;
    l.autoCampos = (l.autoCampos || []).concat(q.campo);
  }

  // El cliente escribe.
  function recibir(l, texto) {
    if (!l.agente || !texto.trim()) return;
    decir(l, 'cliente', texto);
    const a = l.agente, n = u.norm(texto);
    if (a.estado === 'seguimiento') return respuestaSeguimiento(l, texto);
    if (['humano', 'completado', 'sin_respuesta'].includes(a.estado)) { if (a.estado === 'sin_respuesta') a.estado = 'humano'; D.store.guardar(); return; }
    if (/persona|humano|asesor|llam(adme|eis|ame|enme)|hablar con alguien/.test(n)) {
      a.estado = 'humano';
      decir(l, 'doiser', 'Claro, ahora mismo te atiende una persona del equipo.');
      log(l, 'WhatsApp: el cliente pide hablar con una persona');
      D.store.guardar(); return;
    }
    if (a.estado === 'esperando') {
      a.estado = 'conversando';
      if (/^(no|ahora no)\b/.test(n)) { a.estado = 'humano'; decir(l, 'doiser', 'Sin problema, un asesor te llamará cuando te vaya bien.'); D.store.guardar(); return; }
      preguntar(l); D.store.guardar(); return;
    }
    const q = pendientes(l).find(x => x.id === a.pregunta);
    if (!q) { preguntar(l); D.store.guardar(); return; }
    const v = interpretar(q, texto);
    if (v === null) {
      a.dudas = (a.dudas || 0) + 1;
      decir(l, 'doiser', q.opciones ? `Perdona, no te he entendido. ¿Cuál de estas?\n${q.opciones.map(o => '· ' + o).join('\n')}` : 'Perdona, no te he entendido. ¿Me lo puedes decir de otra forma?');
    } else { guardar(l, q, v); preguntar(l); }
    D.store.guardar();
  }

  function cerrar(l) {
    const a = l.agente, s = D.store.servicio(l.servicio);
    a.estado = 'completado'; a.pregunta = null; a.fin = new Date().toISOString();
    decir(l, 'doiser', '¡Perfecto, gracias! Ya tenemos todo. En breve te contactarán las empresas que mejor encajan contigo.');
    a.puntuacion = Math.round(D.matching.calidadLead(l, s) * 100);
    const r = s ? s.preguntas.filter(q => l.respuestas[q.id] !== undefined && l.respuestas[q.id] !== '').map(q => `${q.label.replace(/[¿?]/g, '').toLowerCase()}: ${l.respuestas[q.id]}`) : [];
    const min = Math.max(1, Math.round((new Date(a.fin) - new Date(a.inicio)) / 60000));
    a.resumen = `${l.empresa.tipoCliente || 'Cliente'} en ${l.empresa.provincia || '—'}. ${r.join(' · ')}. Ha respondido en ${min} min${a.dudas ? `, con ${a.dudas} aclaración${a.dudas > 1 ? 'es' : ''}` : ''}.`;
    l.contactado = true;
    log(l, 'WhatsApp: cuestionario completado por el asistente');
    const faltan = D.matching.faltanObligatorios(l, s);
    if (!faltan.length && ['nuevo', 'no_contesta', 'pendiente'].includes(l.estado)) {
      l.estado = 'cualificado'; l.cualificado = a.fin;
      log(l, 'Cualificado por WhatsApp');
    }
  }

  // Pasa el tiempo sin respuesta: recordatorio (hasta 2) y, después, a llamar.
  function sinRespuesta(l) {
    const a = l.agente;
    if (!a || !['esperando', 'conversando'].includes(a.estado)) return;
    if (a.recordatorios < MAX_RECORDATORIOS) {
      a.recordatorios++;
      decir(l, 'doiser', a.recordatorios === 1
        ? `Hola ${l.contacto.nombre}, ¿sigues interesado? Son solo un par de preguntas y te pasamos las mejores opciones.`
        : `Última llamada 🙂 Si prefieres, te llama un asesor: responde «llamadme».`, 'recordatorio_' + a.recordatorios);
      log(l, `WhatsApp: recordatorio ${a.recordatorios}`);
    } else {
      a.estado = 'sin_respuesta';
      log(l, 'WhatsApp: sin respuesta tras 2 recordatorios, pasa a llamada');
    }
    D.store.guardar();
  }

  // Alguien del equipo escribe en la conversación.
  function escribirEquipo(l, texto) {
    if (!texto.trim()) return;
    decir(l, 'equipo', texto);
    l.chat[l.chat.length - 1].usuario = st().config.usuario;
    D.store.guardar();
  }

  // Respuesta que daría el cliente a la pregunta actual (para la demo).
  function respuestaSimulada(l) {
    const a = l.agente;
    if (a.estado === 'esperando') return Math.random() < 0.5 ? 'Sí, dime' : 'Vale';
    if (a.estado === 'seguimiento') {
      const env = l.envios.filter(e => e.estado === 'enviado');
      const p = env.length ? D.store.proveedor(env[Math.floor(Math.random() * env.length)].proveedorId) : null;
      return p && Math.random() < 0.7 ? `Sí, me llamaron y al final he contratado con ${p.nombre}. Muy bien todo.` : 'Me llamaron, pero aún no he decidido.';
    }
    const q = pendientes(l).find(x => x.id === a.pregunta);
    if (!q) return 'Ok';
    const s = D.store.servicio(l.servicio);
    if (q.tipo === 'tipo') { const t = q.opciones[Math.floor(Math.random() * q.opciones.length)]; return { Empresa: 'Es para mi empresa', Autónomo: 'Soy autónomo', Particular: 'Para mí, particular' }[t]; }
    if (q.tipo === 'provincia') return 'Estamos en ' + ['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Málaga', 'Girona', 'Zaragoza'][Math.floor(Math.random() * 7)];
    const v = D.demo.respuestaAleatoria(Math.random, q, l.empresa.tipoCliente || (s && s.tiposCliente[0]));
    if (q.tipo === 'number') return Math.random() < 0.5 ? `Somos ${v}` : String(v);
    return String(v).toLowerCase();
  }

  // Seguimiento a los 7 días del envío.
  function seguimiento(l) {
    if (!l.agente) l.agente = { estado: 'completado', recordatorios: 0 };
    l.chat = l.chat || [];
    l.agente.estadoPrevio = l.agente.estado;
    l.agente.estado = 'seguimiento';
    decir(l, 'doiser', `Hola ${l.contacto.nombre}, ¿qué tal? Hace una semana te pusimos en contacto con varias empresas. ¿Te llamaron? ¿Has contratado con alguna?`, 'seguimiento_7d');
    log(l, 'WhatsApp: seguimiento a los 7 días');
    D.store.guardar();
  }
  function respuestaSeguimiento(l, texto) {
    const n = u.norm(texto);
    const env = l.envios.filter(e => e.estado === 'enviado').map(e => D.store.proveedor(e.proveedorId));
    const p = env.find(x => n.includes(u.norm(x.nombre).split(' ')[0]));
    l.seguimiento = { fecha: new Date().toISOString(), contrato: p && /contrat/.test(n) ? p.id : null, texto };
    l.agente.estado = l.agente.estadoPrevio || 'completado';
    decir(l, 'doiser', '¡Gracias por contárnoslo! Si necesitas algo más, escríbenos por aquí.');
    log(l, l.seguimiento.contrato ? `Seguimiento: ha contratado con ${p.nombre}` : 'Seguimiento: aún no ha contratado');
    D.store.guardar();
  }

  // Guion para la llamada: solo lo que falta por saber.
  function guion(l) {
    const s = D.store.servicio(l.servicio);
    return [`Hola ${l.contacto.nombre}, te llamo de Doiser por tu solicitud${s ? ' de ' + s.nombre.toLowerCase() : ''}.`]
      .concat(pendientes(l).map(q => q.label.replace(/^¿?/, '¿').replace(/\??$/, '?')))
      .concat(['Perfecto. Te pondremos en contacto con las empresas que mejor encajan; te llamarán hoy o mañana.']);
  }

  // Para la demo: cuatro leads recién llegados de Meta, cada uno en un momento distinto de la conversación.
  function demo(state) {
    const rnd = D.rng(11), pick = a => a[Math.floor(rnd() * a.length)];
    ['prl', 'lopd', 'renting_furgo', 'gestoria'].forEach((sid, i) => {
      const s = state.servicios.find(x => x.id === sid);
      const nombre = pick(D.NOMBRES), ap = pick(D.APELLIDOS) + ' ' + pick(D.APELLIDOS);
      const d = { nombre, apellidos: ap, email: u.norm(nombre) + '.' + u.norm(ap.split(' ')[0]) + '@example.com', telefono: '6' + String(Math.floor(rnd() * 1e8)).padStart(8, '0'), comentario: '', extra: {} };
      const l = D.ingest.recibir('meta', D.demo.payload('meta', d, s), state);
      l.creado = new Date(Date.now() - (i + 1) * 23 * 60000).toISOString();
      l.historial.forEach(h => { h.fecha = l.creado; });
      l.responsable = 'Admin';
      state.leads.unshift(l);
      if (!iniciar(l, true)) return;
      l.agente.inicio = l.chat[0].fecha = l.creado;
      if (i === 0) { recibir(l, 'Sí, dime'); for (let k = 0; k < 8 && l.agente.estado === 'conversando'; k++) recibir(l, respuestaSimulada(l)); }
      else if (i === 1) { recibir(l, 'Vale'); recibir(l, respuestaSimulada(l)); }
      else if (i === 2) { recibir(l, 'Sí'); recibir(l, 'Prefiero que me llaméis, gracias'); }
    });
  }

  return { ESTADOS, iniciar, recibir, sinRespuesta, escribirEquipo, respuestaSimulada, seguimiento, guion, pendientes, interpretar, demo };
})();
