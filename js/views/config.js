// Configuración: reglas del algoritmo, automatismos y cuestionarios por servicio.
D.views.config = {
  render() {
    const st = D.store.get(), u = D.u, p = st.pesos;
    const etiquetas = { precio: 'Precio que paga', calidad: 'Pocas invalidaciones', conversion: 'Contrataciones', reparto: 'Reparto equilibrado', prioridad: 'Prioridad' };
        return `
      <div class="top"><h1>Ajustes</h1></div>
      <div class="card"><h2>Conexiones</h2>
        ${[
          ['Meta · formularios', `<select data-change="cfgVia" style="width:auto"><option value="ghl" ${st.config.via !== 'directo' ? 'selected' : ''}>A través de GoHighLevel</option><option value="directo" ${st.config.via === 'directo' ? 'selected' : ''}>Directo</option></select>`],
          ['WhatsApp', `<span class="sub">${st.config.via === 'directo' ? 'Directo · asistente del gestor' : 'A través de GoHighLevel'}</span>`],
          ['Google Ads · formularios', '<span class="sub">Directo</span>'],
          ['Web doiser.com', '<span class="sub">Directo</span>'],
          ['Holded · facturas', '<span class="sub">Directo</span>'],
          ['GoCardless · cobros', '<span class="sub">Directo</span>']
        ].map(([n, v]) => `<div class="crow"><span class="name">${n}</span>${v}<span class="pill p-grey">Simulado</span></div>`).join('')}
      </div>
      <div class="cols">
        <div class="card"><h2>Peso de cada criterio</h2>
          <form id="fPesos" onsubmit="return false">${Object.keys(p).map(k => `<div class="row" style="justify-content:space-between;padding:6px 0"><span>${etiquetas[k]}</span>
            <span class="row"><input type="range" min="0" max="50" name="${k}" value="${p[k]}" data-change="cfgPeso" style="width:140px;padding:0"><b style="width:26px;text-align:right">${p[k]}</b></span></div>`).join('')}</form>
        </div>
        <div class="card"><h2>Automatismos</h2>
          <label class="check" style="font-size:14px;color:var(--text);padding:6px 0"><input type="checkbox" data-change="cfgAuto" ${st.config.modoAuto ? 'checked' : ''}> Enviar automáticamente al cualificar</label>
          <label class="check" style="font-size:14px;color:var(--text);padding:6px 0"><input type="checkbox" data-change="cfgAgente" ${st.config.agente !== false ? 'checked' : ''}> Asistente de WhatsApp que cualifica al entrar el lead (conexión directa)</label>
          <label class="check" style="font-size:14px;color:var(--text);padding:6px 0"><input type="checkbox" data-change="cfgWaB" ${st.config.waBienvenida ? 'checked' : ''}> Si el asistente está apagado, WhatsApp de bienvenida</label>
          <label class="check" style="font-size:14px;color:var(--text);padding:6px 0"><input type="checkbox" data-change="cfgWa" ${st.config.whatsapp ? 'checked' : ''}> WhatsApp si no contesta (cierra tras ${D.MAX_INTENTOS})</label>
          <label class="check" style="font-size:14px;color:var(--text);padding:6px 0"><input type="checkbox" data-change="cfgCierre" ${st.config.cierreAuto !== false ? 'checked' : ''}> Facturar y cobrar el día 1 de cada mes</label>
          <div class="row" style="justify-content:space-between;margin-top:14px"><span>Usuario</span><select data-change="cfgUsuario" style="width:auto">${['Dani', 'Joan', 'Marcel', 'Ignasi', 'Òscar'].map(x => `<option ${x === st.config.usuario ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
          <div class="row" style="justify-content:space-between;margin-top:14px"><span>Datos de prueba</span><button class="btn" data-action="cfgReset">Reiniciar</button></div>
        </div>
      </div>
      <div class="card" style="padding:8px 12px"><table><thead><tr><th>Servicio</th><th>Preguntas en la llamada</th><th class="r">Máx. proveedores</th></tr></thead><tbody>
        ${st.servicios.map((s, i) => `<tr><td><div class="name">${u.esc(s.nombre)}</div><div class="sub">${s.cplRef} € ref.</div></td>
          <td class="small">${s.preguntas.map(q => `<span class="${q.obligatorio ? 'req' : ''}">${u.esc(q.label)}</span>`).join(' · ')}</td>
          <td class="r"><select data-change="cfgMax" data-i="${i}" style="width:64px">${[1, 2, 3].map(n => `<option ${n === s.maxProveedores ? 'selected' : ''}>${n}</option>`).join('')}</select></td></tr>`).join('')}
      </tbody></table></div>`;
  }
};
D.act.cfgPeso = el => { D.store.get().pesos[el.name] = Number(el.value); D.store.guardar(); D.render(); };
D.act.cfgAuto = el => { D.store.get().config.modoAuto = el.checked; D.store.guardar();  };
D.act.cfgWaB = el => { D.store.get().config.waBienvenida = el.checked; D.store.guardar(); };
D.act.cfgWa = el => { D.store.get().config.whatsapp = el.checked; D.store.guardar(); };
D.act.cfgVia = el => { D.store.get().config.via = el.value; D.store.guardar(); D.render(); D.ui.toast(el.value === 'directo' ? 'Meta y WhatsApp conectados directamente' : 'Meta y WhatsApp a través de GoHighLevel'); };
D.act.cfgAgente = el => { D.store.get().config.agente = el.checked; D.store.guardar(); };
D.act.cfgCierre = el => { D.store.get().config.cierreAuto = el.checked; D.store.guardar(); };
D.act.cfgUsuario = el => { D.store.get().config.usuario = el.value; D.store.guardar(); };
D.act.cfgMax = el => { D.store.get().servicios[Number(el.dataset.i)].maxProveedores = Number(el.value); D.store.guardar(); D.ui.toast('Guardado'); };
D.act.cfgReset = () => { D.store.reiniciar(); D.views.entrada.ultimo = null; D.go('#resumen'); D.ui.toast('Demo reiniciada'); };
