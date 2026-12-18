// Facturación mensual: cierre del mes → facturas en Holded → cobro por GoCardless.
D.views.facturacion = {
  mes: null,
  render() {
    const st = D.store.get(), u = D.u;
    const meses = [...new Set(st.leads.flatMap(l => l.envios.map(e => u.mes(e.fecha))))].sort().reverse();
    if (!this.mes) this.mes = u.mesAnterior();
    const ym = this.mes;
    const borradores = D.billing.pendientes(st, ym).filter(b => b.cobrables.length);
    const pendiente = borradores.reduce((s, b) => s + b.total, 0);
    const emitidas = st.facturas.filter(f => f.mes === ym).sort((a, b) => a.numero.localeCompare(b.numero));
    const suma = est => emitidas.filter(f => est.includes(f.estado)).reduce((s, f) => s + f.total, 0);
    const enCurso = ym === u.mesActual();
    const enCobro = emitidas.some(f => f.estado === 'cobro');
    const estado = {
      emitida: '<span class="pill p-blue">En Holded</span>',
      cobro: '<span class="pill p-violet">Cobrando</span>',
      cobrada: '<span class="pill p-green">Cobrada</span>',
      devuelta: '<span class="pill p-red">Devuelta</span>'
    };
    const accion = f => {
      if (f.estado === 'emitida' && f.pago === 'GoCardless') return `<button class="btn ghost" data-action="facCobrar" data-f="${f.id}">Cobrar</button>`;
      if (f.estado === 'emitida') return `<button class="btn ghost" data-action="facPagada" data-f="${f.id}">Marcar cobrada</button>`;
      if (f.estado === 'devuelta') return `<button class="btn ghost" data-action="facCobrar" data-f="${f.id}">Reintentar</button>`;
      return '';
    };
    const sig = new Date(); sig.setMonth(sig.getMonth() + 1, 1);

    return `
      <div class="top"><h1>Facturación</h1>
        <div class="row">${st.config.cierreAuto !== false ? `<span class="pill p-green">Cierre automático · ${sig.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>` : ''}
        <select data-change="facMes" style="width:auto">${meses.map(m => `<option value="${m}" ${m === ym ? 'selected' : ''}>${u.nombreMes(m)}</option>`).join('')}</select></div></div>
      <div class="kpis">
        <div class="kpi"><div class="v">${u.eur(pendiente)}</div><div class="l">Por facturar${enCurso ? ' (mes en curso)' : ''}</div></div>
        <div class="kpi"><div class="v">${u.eur(suma(['emitida', 'cobro']))}</div><div class="l">Facturado, pendiente de cobro</div></div>
        <div class="kpi"><div class="v" style="color:var(--green)">${u.eur(suma(['cobrada']))}</div><div class="l">Cobrado</div></div>
        <div class="kpi"><div class="v" style="color:${suma(['devuelta']) ? 'var(--red)' : 'inherit'}">${u.eur(suma(['devuelta']))}</div><div class="l">Devuelto</div></div>
      </div>
      ${borradores.length ? `<div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Por facturar</h2>
          <button class="btn primary" data-action="facCerrar">Crear ${borradores.length} facturas y cobrar</button></div>
        <table><thead><tr><th>Proveedor</th><th class="r">Leads</th><th class="r">Base</th><th class="r">Total con IVA</th><th>Cobro</th></tr></thead><tbody>
        ${borradores.map(b => `<tr><td class="name">${u.esc(b.proveedor.nombre)}</td><td class="r">${b.cobrables.length}${b.gratis ? `<span class="sub"> +${b.gratis} gratis</span>` : ''}</td><td class="r">${u.eur(b.base)}</td><td class="r">${u.eur(b.total)}</td><td class="sub">${u.esc(b.proveedor.pago)}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Facturas</h2>
          ${enCobro ? '<button class="btn" data-action="facResolver">Simular respuesta del banco</button>' : ''}</div>
        ${emitidas.length ? `<table><thead><tr><th>Factura</th><th>Proveedor</th><th class="r">Leads</th><th class="r">Total</th><th>Cobro</th><th>Estado</th><th></th></tr></thead><tbody>
          ${emitidas.map(f => `<tr><td><a href="#" class="name" data-action="facVer" data-f="${f.id}">${f.numero}</a></td><td>${u.esc(D.store.proveedor(f.proveedorId).nombre)}</td><td class="r">${f.lineas}</td><td class="r">${u.eur(f.total)}</td>
            <td class="sub">${u.esc(f.pago)}</td><td>${estado[f.estado] || estado.emitida}${f.motivo ? `<div class="sub">${u.esc(f.motivo)}</div>` : ''}</td>
            <td class="r">${accion(f)}</td></tr>`).join('')}
          </tbody></table>` : '<div class="empty">Sin facturas este mes</div>'}
      </div>`;
  },

  // Vista de la factura tal como quedaría en Holded, con lo que se envía a Holded y a GoCardless.
  factura(f) {
    const u = D.u, p = D.store.proveedor(f.proveedorId);
    const lineas = f.holded.items;
    D.ui.modal(f.numero, `
      <div class="invoice">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <div><div class="logo" style="padding:0;font-size:22px">doiser<span>•</span></div>
            <div class="sub">D.O.I. Servicios Empresariales SL<br>Rambla d'Egara 235, 4t C · Terrassa</div></div>
          <div style="text-align:right"><div class="name">Factura ${f.numero}</div><div class="sub">${u.fechaHora(f.fecha).split(' ')[0]} · ${u.nombreMes(f.mes)}</div></div>
        </div>
        <div style="margin:18px 0 12px"><div class="sub">Cliente</div><div class="name">${u.esc(p.nombre)}</div><div class="sub">${u.esc(p.email)}</div></div>
        <table><thead><tr><th>Concepto</th><th class="r">Uds.</th><th class="r">Precio</th><th class="r">Importe</th></tr></thead><tbody>
          ${lineas.map(x => `<tr><td>${u.esc(x.name)}</td><td class="r">${x.units}</td><td class="r">${u.eur(x.subtotal)}</td><td class="r">${u.eur(x.units * x.subtotal)}</td></tr>`).join('')}
          <tr><td colspan="3" class="r sub">Base imponible</td><td class="r">${u.eur(f.base)}</td></tr>
          <tr><td colspan="3" class="r sub">IVA 21 %</td><td class="r">${u.eur(f.iva)}</td></tr>
          <tr><td colspan="3" class="r name">Total</td><td class="r name">${u.eur(f.total)}</td></tr>
        </tbody></table>
        <div class="sub" style="margin-top:10px">Forma de pago: ${u.esc(f.pago)}${f.pago === 'GoCardless' ? ' (domiciliación SEPA)' : ''}</div>
      </div>
      ${f.detalle ? `<details style="margin-top:14px"><summary>Leads incluidos (${f.detalle.length})</summary>
        <table style="margin-top:8px"><tbody>${f.detalle.map(d => `<tr><td><a href="#lead-${d.leadId}">${d.leadId}</a></td><td>${u.esc(d.cliente)}</td><td class="sub">${u.esc(D.store.servicio(d.servicio)?.nombre || '')}</td><td class="r">${u.eur(d.precio)}</td></tr>`).join('')}</tbody></table></details>` : ''}
      <details style="margin-top:10px"><summary>Envío a Holded</summary>${D.ui.json(f.holded)}</details>
      ${f.gocardless ? `<details style="margin-top:10px"><summary>Cobro en GoCardless · ${u.esc(f.gocardless.status)}</summary>${D.ui.json(f.gocardless)}</details>` : ''}`);
    document.querySelector('#modal .modal').classList.add('wide');
  }
};
D.act.facMes = el => { D.views.facturacion.mes = el.value; D.render(); };
// Lo que haría solo el cierre automático del día 1: crear las facturas y lanzar los cobros.
D.act.facCerrar = () => {
  const st = D.store.get(), ym = D.views.facturacion.mes;
  const creadas = D.billing.emitir(st, ym, D.billing.pendientes(st, ym));
  const cobros = D.billing.cobrar(st, creadas);
  D.store.guardar(); D.render();
  D.ui.toast(`${creadas.length} facturas creadas en Holded · ${cobros.length} cobros lanzados`);
};
D.act.facCobrar = el => {
  const st = D.store.get(), f = st.facturas.find(x => x.id === el.dataset.f);
  D.billing.cobrar(st, [f]); D.store.guardar(); D.render();
};
D.act.facPagada = el => {
  const f = D.store.get().facturas.find(x => x.id === el.dataset.f);
  f.estado = 'cobrada'; f.cobrada = new Date().toISOString();
  D.store.guardar(); D.render();
};
D.act.facResolver = () => {
  const r = D.billing.resolverCobros(D.store.get());
  D.store.guardar(); D.render();
  D.ui.toast(`${r.ok} cobrada${r.ok === 1 ? '' : 's'}${r.ko ? ` · ${r.ko} devuelta${r.ko === 1 ? '' : 's'}` : ''}`);
};
D.act.facVer = el => D.views.facturacion.factura(D.store.get().facturas.find(x => x.id === el.dataset.f));
