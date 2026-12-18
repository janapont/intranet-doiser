// Fase 1: GoHighLevel se queda para Meta y WhatsApp. Cuando el equipo da un lead por tratado
// (etapa «Enviar lead a la intranet»), llega solo al gestor, listo para elegir proveedores.
D.views.ghl = {
  ultimo: null,
  render() {
    const st = D.store.get(), u = D.u, ops = st.ghl.ops;
    const serv = o => D.store.servicio(o.campos.categoria)?.nombre || '—';
    const pendientes = ops.filter(o => !o.intranetId && o.etapa !== 'Perdidos')
      .sort((a, b) => (D.GHL.TRATADAS.includes(b.etapa) - D.GHL.TRATADAS.includes(a.etapa)) || b.creado.localeCompare(a.creado));
    const pasados = ops.filter(o => o.intranetId).sort((a, b) => (b.pasado || '').localeCompare(a.pasado || ''));

    return `
      <div class="top"><div><h1>GoHighLevel</h1><div class="sub">Al marcar un lead como tratado en GoHighLevel, llega solo aquí.</div></div></div>
      <div class="cols bridge">
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">En GoHighLevel</h2><span class="sub">${pendientes.length}</span></div>
          ${pendientes.map(o => `<div class="brow">
            <div class="click" data-action="ghlAbrir" data-id="${o.id}"><div class="name">${u.esc(o.nombre)} ${u.esc(o.apellidos)}</div><div class="sub">${u.esc(serv(o))}</div></div>
            <span class="tag">${u.esc(o.etapa)}</span>
            <button class="btn" data-action="ghlPasar" data-id="${o.id}" title="Mover a «${D.GHL.ETAPA_INTRANET}»">Tratado →</button>
          </div>`).join('') || '<div class="empty">Nada pendiente</div>'}
        </div>
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">En el gestor</h2><span class="sub">${pasados.length}</span></div>
          ${pasados.map(o => { const l = D.store.lead(o.intranetId); if (!l) return '';
            const falta = (l.avisos || []).find(a => a.startsWith('Falta'));
            return `<a class="brow ${o.id === this.ultimo ? 'fresh' : ''}" href="#lead-${l.id}">
              <div><div class="name">${u.esc(l.contacto.nombre)} ${u.esc(l.contacto.apellidos)}</div><div class="sub">${u.esc(serv(o))}${l.empresa.provincia ? ' · ' + u.esc(l.empresa.provincia) : ''}</div></div>
              ${l.estado === 'enviado' ? D.ui.badgeEstado('enviado') : falta && l.estado !== 'cualificado' ? `<span class="pill p-amber">${u.esc(falta)}</span>` : '<span class="pill p-violet">Listo para enviar</span>'}
              <span class="sub">${u.hace(o.pasado)}</span></a>`; }).join('') || '<div class="empty">Aún no ha llegado ninguno</div>'}
        </div>
      </div>`;
  },

  // Ficha del contacto en GoHighLevel, para completar los campos antes de darlo por tratado.
  ficha(op) {
    const st = D.store.get(), u = D.u, s = D.store.servicio(op.campos.categoria);
    const sel = (name, opts, val) => `<select name="${name}">${opts.map(o => `<option ${o === val ? 'selected' : ''}>${u.esc(o)}</option>`).join('')}</select>`;
    const preguntas = s ? s.preguntas.map(q => `<div class="field"><label>${q.obligatorio ? `<span class="req">${u.esc(q.label)}</span>` : u.esc(q.label)}</label>
      ${q.opciones ? sel('q_' + q.id, [''].concat(q.opciones), op.respuestas[q.id] || '') : `<input name="q_${q.id}" type="${q.tipo === 'number' ? 'number' : 'text'}" value="${u.esc(op.respuestas[q.id] ?? '')}">`}</div>`).join('') : '';
    D.ui.modal(`${u.esc(op.nombre)} ${u.esc(op.apellidos)}`, `
      <div class="sub" style="margin:-8px 0 16px">GoHighLevel · ${u.esc(op.telefono)} · ${u.esc(op.etapa)}</div>
      <form id="fGhl" onsubmit="return false" class="form">
        <div class="field"><label>Categoria</label><select name="categoria" data-change="ghlCategoria" data-id="${op.id}">${st.servicios.map(x => `<option value="${x.id}" ${x.id === op.campos.categoria ? 'selected' : ''}>${u.esc(x.nombre)}</option>`).join('')}</select></div>
        <div class="field"><label>Provincia</label>${sel('provincia', [''].concat(D.PROVINCIAS), op.campos.provincia)}</div>
        <div class="field"><label>Tipo de cliente</label>${sel('tipoCliente', [''].concat(D.TIPOS_CLIENTE), op.campos.tipoCliente)}</div>
        <div class="field"><label>Tamaño</label>${sel('tamano', D.GHL.TAMANOS, op.campos.tamano)}</div>
        ${preguntas}
        <div class="field full"><label>Notas</label><textarea name="notas" rows="2">${u.esc(op.notas)}</textarea></div>
      </form>
      <div class="row" style="justify-content:flex-end;margin-top:16px">
        <button class="btn" data-action="ghlGuardar" data-id="${op.id}">Guardar</button>
        <button class="btn primary" data-action="ghlGuardar" data-id="${op.id}" data-pasar="1">Tratado →</button>
      </div>`);
    document.querySelector('#modal .modal').classList.add('wide');
  }
};

D.act.ghlPasar = el => {
  const op = D.store.get().ghl.ops.find(o => o.id === el.dataset.id);
  if (!op || op.intranetId) return;
  op.etapa = D.GHL.ETAPA_INTRANET;
  const r = D.ops.desdeGHL(op);
  op.pasado = r.lead.creado;
  D.store.guardar();
  D.views.ghl.ultimo = op.id;
  D.render();
};
D.act.ghlAbrir = el => {
  const op = D.store.get().ghl.ops.find(o => o.id === el.dataset.id);
  if (op) D.views.ghl.ficha(op);
};
function ghlLeerFicha() {
  const d = Object.fromEntries(new FormData(document.getElementById('fGhl')).entries());
  const respuestas = {};
  Object.keys(d).filter(k => k.startsWith('q_') && d[k] !== '').forEach(k => { respuestas[k.slice(2)] = d[k]; });
  return { campos: { categoria: d.categoria, provincia: d.provincia, tipoCliente: d.tipoCliente, tamano: d.tamano }, notas: d.notas || '', respuestas };
}
D.act.ghlGuardar = el => {
  const op = D.store.get().ghl.ops.find(o => o.id === el.dataset.id);
  Object.assign(op, ghlLeerFicha());
  D.ui.cerrarModal();
  if (el.dataset.pasar) D.act.ghlPasar(el);
  else { D.store.guardar(); D.render(); D.ui.toast('Guardado en GoHighLevel'); }
};
// Al cambiar la categoría se muestran sus preguntas (sin guardar todavía).
D.act.ghlCategoria = el => {
  const op = D.store.get().ghl.ops.find(o => o.id === el.dataset.id);
  const f = ghlLeerFicha();
  D.views.ghl.ficha(Object.assign({}, op, f, { respuestas: {} }));
};
