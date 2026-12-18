// GoHighLevel (simulado): el pipeline tal como lo usa hoy el equipo.
// Al mover una oportunidad a «Enviar lead a la intranet», el lead aparece solo en la intranet.
D.views.ghl = {
  render() {
    const st = D.store.get(), u = D.u, g = st.ghl;
    const col = etapa => {
      const ops = g.ops.filter(o => o.etapa === etapa);
      const destino = etapa === D.GHL.ETAPA_INTRANET;
      return `<div class="kcol${destino ? ' dest' : ''}" data-etapa="${u.esc(etapa)}">
        <div class="kh"><span>${u.esc(etapa)}</span><b>${ops.length}</b></div>
        ${destino && !ops.length ? '<div class="kdrop">Arrastra aquí</div>' : ''}
        ${ops.map(o => {
          const s = D.store.servicio(o.campos.categoria);
          return `<div class="kcard" draggable="true" data-id="${o.id}" data-action="ghlAbrir">
            <div class="name">${u.esc(o.nombre)} ${u.esc(o.apellidos)}</div>
            <div class="sub">${u.esc(s ? s.nombre : '—')}</div>
            <div class="sub">${u.esc(o.telefono)}</div>
            ${o.intranetId ? `<a class="pill p-green" href="#lead-${o.intranetId}">En la intranet · ${o.intranetId}</a>` : ''}
          </div>`;
        }).join('')}
      </div>`;
    };
    return `
      <div class="top"><div><h1>GoHighLevel</h1><div class="sub">Pipeline ${D.GHL.PIPELINE} · simulado</div></div>
        ${g.enviados ? `<span class="pill p-green">${g.enviados} pasados a la intranet</span>` : ''}</div>
      <div class="kanban">${D.GHL.ETAPAS.map(col).join('')}</div>`;
  },
  after() {
    document.querySelectorAll('.kcard').forEach(c => c.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('drag');
    }));
    document.querySelectorAll('.kcol').forEach(col => {
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', e => {
        e.preventDefault(); col.classList.remove('over');
        D.views.ghl.mover(e.dataTransfer.getData('text/plain'), col.dataset.etapa);
      });
    });
  },

  // Cambia de etapa. Si la etapa es la de la intranet, se lanza el «webhook».
  mover(id, etapa) {
    const st = D.store.get(), op = st.ghl.ops.find(o => o.id === id);
    if (!op || op.etapa === etapa) return;
    op.etapa = etapa;
    if (etapa === D.GHL.ETAPA_INTRANET && !op.intranetId) {
      const r = D.ops.desdeGHL(op);
      D.render();
      this.resultado(op, r);
      return;
    }
    D.store.guardar();
    D.render();
  },

  // Ficha del contacto de GoHighLevel: campos personalizados y preguntas del servicio.
  ficha(op) {
    const st = D.store.get(), u = D.u, s = D.store.servicio(op.campos.categoria);
    const sel = (name, opts, val) => `<select name="${name}">${opts.map(o => `<option ${o === val ? 'selected' : ''}>${u.esc(o)}</option>`).join('')}</select>`;
    const preguntas = s ? s.preguntas.map(q => `<div class="field"><label>${q.obligatorio ? `<span class="req">${u.esc(q.label)}</span>` : u.esc(q.label)}</label>
      ${q.opciones ? sel('q_' + q.id, [''].concat(q.opciones), op.respuestas[q.id] || '') : `<input name="q_${q.id}" type="${q.tipo === 'number' ? 'number' : 'text'}" value="${u.esc(op.respuestas[q.id] ?? '')}">`}</div>`).join('') : '';
    D.ui.modal(`${u.esc(op.nombre)} ${u.esc(op.apellidos)}`, `
      <div class="sub" style="margin:-8px 0 16px">${u.esc(op.telefono)} · ${u.esc(op.email)} · ${u.esc(op.workflow)}</div>
      <form id="fGhl" onsubmit="return false">
        <div class="field"><label>Etapa</label>${sel('etapa', D.GHL.ETAPAS, op.etapa)}</div>
        <div class="cols">
          <div class="field"><label>Categoria</label><select name="categoria" data-change="ghlCategoria" data-id="${op.id}">${st.servicios.map(x => `<option value="${x.id}" ${x.id === op.campos.categoria ? 'selected' : ''}>${u.esc(x.nombre)}</option>`).join('')}</select></div>
          <div class="field"><label>Provincia</label>${sel('provincia', [''].concat(D.PROVINCIAS), op.campos.provincia)}</div>
          <div class="field"><label>Tipo de cliente</label>${sel('tipoCliente', [''].concat(D.TIPOS_CLIENTE), op.campos.tipoCliente)}</div>
          <div class="field"><label>Tamaño</label>${sel('tamano', D.GHL.TAMANOS, op.campos.tamano)}</div>
        </div>
        <div class="cols">${preguntas}</div>
        <div class="field"><label>Notas</label><textarea name="notas" rows="2">${u.esc(op.notas)}</textarea></div>
      </form>
      <div class="row" style="justify-content:flex-end;margin-top:8px">
        ${op.intranetId ? `<a class="btn" href="#lead-${op.intranetId}">Ver en la intranet</a>` : ''}
        <button class="btn" data-action="ghlGuardar" data-id="${op.id}">Guardar</button>
        ${op.intranetId ? '' : `<button class="btn primary" data-action="ghlGuardar" data-id="${op.id}" data-intranet="1">Enviar lead a la intranet</button>`}
      </div>`);
    document.querySelector('#modal .modal').classList.add('wide');
  },

  // Qué ha pasado tras el webhook: dónde está el lead y cómo se han trasladado los campos.
  resultado(op, r) {
    const u = D.u, l = r.lead, s = D.store.servicio(l.servicio);
    const valores = [
      `${l.contacto.nombre} ${l.contacto.apellidos}`, l.contacto.telefono, l.contacto.email, s ? s.nombre : '—',
      l.empresa.provincia || '—', l.empresa.tipoCliente || '—', l.empresa.tamano || '—',
      s ? s.preguntas.filter(q => l.respuestas[q.id] !== undefined && l.respuestas[q.id] !== '').length + ' respuestas' : '—', 'Facebook'
    ];
    D.ui.modal('Lead pasado a la intranet', `
      <div class="row" style="margin-bottom:16px">
        ${r.faltan.length ? `<span class="pill p-amber">Falta: ${u.esc(r.faltan.join(', '))}</span>` : '<span class="pill p-green">Listo para elegir proveedores</span>'}
        <span class="muted">${l.id} · ${u.esc(l.contacto.nombre)} ${u.esc(l.contacto.apellidos)}</span></div>
      <table><thead><tr><th>GoHighLevel</th><th>Intranet</th><th>Valor</th></tr></thead><tbody>
        ${D.GHL.MAPEO_INTRANET.map(([a, b], i) => `<tr><td>${u.esc(a)}</td><td>${u.esc(b)}</td><td>${u.esc(valores[i])}</td></tr>`).join('')}
      </tbody></table>
      <div class="row" style="justify-content:flex-end;margin-top:16px">
        <button class="btn" data-action="cerrarModal">Seguir en GoHighLevel</button>
        <a class="btn primary" href="#lead-${l.id}">Abrir en la intranet</a></div>`);
    document.querySelector('#modal .modal').classList.add('wide');
  }
};

D.act.ghlAbrir = (el, e) => {
  if (e.target.closest('a')) return;
  const op = D.store.get().ghl.ops.find(o => o.id === el.dataset.id);
  if (op) D.views.ghl.ficha(op);
};
D.act.ghlGuardar = el => {
  const st = D.store.get(), op = st.ghl.ops.find(o => o.id === el.dataset.id);
  const d = Object.fromEntries(new FormData(document.getElementById('fGhl')).entries());
  op.campos = { categoria: d.categoria, provincia: d.provincia, tipoCliente: d.tipoCliente, tamano: d.tamano };
  op.notas = d.notas || '';
  op.respuestas = {};
  Object.keys(d).filter(k => k.startsWith('q_') && d[k] !== '').forEach(k => { op.respuestas[k.slice(2)] = d[k]; });
  const etapa = el.dataset.intranet ? D.GHL.ETAPA_INTRANET : d.etapa;
  D.ui.cerrarModal();
  if (etapa !== op.etapa) D.views.ghl.mover(op.id, etapa);
  else { D.store.guardar(); D.render(); D.ui.toast('Guardado'); }
};
// Al cambiar la categoría se muestran sus preguntas (sin guardar todavía).
D.act.ghlCategoria = el => {
  const op = D.store.get().ghl.ops.find(o => o.id === el.dataset.id);
  const d = Object.fromEntries(new FormData(document.getElementById('fGhl')).entries());
  D.views.ghl.ficha(Object.assign({}, op, { etapa: d.etapa, notas: d.notas, respuestas: {},
    campos: { categoria: d.categoria, provincia: d.provincia, tipoCliente: d.tipoCliente, tamano: d.tamano } }));
};
