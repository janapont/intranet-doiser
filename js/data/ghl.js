// Simulación de GoHighLevel: el pipeline «GESTOR DE LEADS» tal como está montado hoy
// (mismas etapas y campos personalizados), con contactos ficticios.
// Cuando una oportunidad pasa a «Enviar lead a la intranet», GoHighLevel lanza un webhook
// (acción «Webhook» de un workflow) y la intranet crea el lead. Aquí se simula ese webhook.
window.D = window.D || {};

D.GHL = {
  PIPELINE: 'GESTOR DE LEADS',
  ETAPAS: ['Nuevo', 'Contactado', 'No contesta', 'Pendiente', 'Seguimiento', 'Ganado', 'Perdidos', 'Enviar lead a la intranet'],
  ETAPA_INTRANET: 'Enviar lead a la intranet',
  TAMANOS: ['', 'Solo yo', '2-5', '6-10', '11-49', '50-249', '250 o más'],
  // Etapas en las que el equipo ya ha hablado con el cliente.
  TRATADAS: ['Contactado', 'Seguimiento', 'Ganado']
};

D.ghl = (function () {
  const u = D.u;

  // Contactos de ejemplo repartidos por las etapas, con más o menos datos según lo avanzados que están.
  function generar(state) {
    const rnd = D.rng(77);
    const pick = a => a[Math.floor(rnd() * a.length)];
    const reparto = [['Nuevo', 5], ['Contactado', 4], ['No contesta', 4], ['Pendiente', 3], ['Seguimiento', 3], ['Perdidos', 1]];
    const lineas = ['prl', 'lopd', 'renting_coche', 'renting_furgo', 'gestoria', 'tpv', 'control_horario', 'seguro_baja'];
    const ops = [];
    let n = 0;
    for (const [etapa, cuantos] of reparto) {
      for (let i = 0; i < cuantos; i++) {
        const s = state.servicios.find(x => x.id === lineas[(n * 3 + i) % lineas.length]);
        const nombre = pick(D.NOMBRES), apellido = pick(D.APELLIDOS) + ' ' + pick(D.APELLIDOS);
        const tipo = pick(s.tiposCliente.filter(t => t !== 'Particular').length ? s.tiposCliente.filter(t => t !== 'Particular') : s.tiposCliente);
        const avanzado = ['Contactado', 'Seguimiento'].includes(etapa);
        const op = {
          id: 'ghl' + (++n),
          contactId: 'c' + Math.floor(rnd() * 1e9).toString(36),
          nombre, apellidos: apellido,
          telefono: '+34 6' + String(Math.floor(rnd() * 1e8)).padStart(8, '0').replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3'),
          email: u.norm(nombre) + '.' + u.norm(apellido.split(' ')[0]) + '@example.com',
          workflow: 'Nuevo lead – ' + s.nombre,
          etapa,
          creado: new Date(Date.now() - Math.floor(rnd() * 9 * 864e5)).toISOString(),
          campos: {
            categoria: s.id,
            provincia: avanzado || rnd() < 0.3 ? pick(['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Málaga', 'Zaragoza', 'Alicante', 'Murcia', 'Bizkaia']) : '',
            tipoCliente: avanzado || rnd() < 0.3 ? tipo : '',
            tamano: avanzado ? pick(D.GHL.TAMANOS.slice(1, 5)) : ''
          },
          respuestas: {},
          notas: avanzado ? pick(['Llamado, muy interesado.', 'Quiere presupuestos esta semana.', 'Prefiere que le llamen por la tarde.', 'Comparando con su proveedor actual.']) : '',
          intranetId: null
        };
        if (avanzado) for (const q of s.preguntas.filter(q => q.obligatorio)) op.respuestas[q.id] = D.demo.respuestaAleatoria(rnd, q, tipo);
        // Un par de contactos en Seguimiento con un dato pendiente, para ver el aviso.
        if (etapa === 'Seguimiento' && i === 0) { const q = s.preguntas.find(q => q.obligatorio); if (q) delete op.respuestas[q.id]; }
        ops.push(op);
      }
    }
    state.ghl = { ops, enviados: 0 };
  }

  // Payload del webhook de un workflow de GoHighLevel: datos del contacto, campos personalizados
  // por nombre y datos de la oportunidad.
  function payload(op, state) {
    const s = state.servicios.find(x => x.id === op.campos.categoria);
    const p = {
      contact_id: op.contactId,
      first_name: op.nombre, last_name: op.apellidos, full_name: `${op.nombre} ${op.apellidos}`,
      email: op.email, phone: op.telefono,
      tags: ['facebook lead', s ? s.nombre.toLowerCase() : ''],
      contact_source: 'facebook form lead',
      date_created: op.creado,
      'Provincia': op.campos.provincia,
      'Categoria': s ? s.nombre : '',
      'Tipo de cliente': op.campos.tipoCliente,
      'Tamaño': op.campos.tamano,
      'Notas': op.notas,
      pipeline_name: D.GHL.PIPELINE,
      pipeline_stage: op.etapa,
      opportunity_name: `${op.nombre} ${op.apellidos} – ${s ? s.nombre : ''}`,
      opportunity_source: op.workflow,
      workflow: { id: 'wf_enviar_intranet', name: 'Enviar lead a la intranet' }
    };
    if (s) for (const q of s.preguntas) if (op.respuestas[q.id] !== undefined && op.respuestas[q.id] !== '') p[q.label] = op.respuestas[q.id];
    return p;
  }

  // Un lead de Meta entra en GoHighLevel (como hoy, por el workflow «Nuevo lead – línea»).
  function nuevoDesdeMeta(state, d, s) {
    const op = {
      id: 'ghl' + (state.ghl.ops.length + 1) + Date.now().toString(36).slice(-3),
      contactId: 'c' + Math.random().toString(36).slice(2, 9),
      nombre: d.nombre, apellidos: d.apellidos, telefono: d.telefono, email: d.email,
      workflow: 'Nuevo lead – ' + s.nombre, etapa: 'Nuevo', creado: new Date().toISOString(),
      campos: { categoria: s.id, provincia: '', tipoCliente: '', tamano: '' },
      respuestas: Object.assign({}, d.extra || {}), notas: d.comentario || '', intranetId: null
    };
    state.ghl.ops.push(op);
    return op;
  }

  return { generar, payload, nuevoDesdeMeta };
})();
