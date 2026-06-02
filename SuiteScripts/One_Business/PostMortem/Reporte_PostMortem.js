/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/ui/serverWidget', 'N/query', 'N/log'], (ui, query, log) => {
  const TITLE = 'Reporte PostMortem';

  const COLUMNS_RESUMEN = [
    { key: 'categoria', label: 'Status' },
    { key: 'codigo', label: 'Codigo' },
    { key: 'descripcion', label: 'Descripcion' },
    { key: 'Importe_AI_CDZ_Admin', label: 'Importe AI <br> CDZ Admin' },
    { key: 'Importe_AI_CDZ_NOAdmin', label: 'Importe AI <br> CDZ No Admin' },
    { key: 'Importe_AI_CDZ_INTERNACIONAL', label: 'Importe AI <br> CDZ Internacional' },
    { key: 'Cantidad_CDZ_Admin', label: 'Cantidad AI <br> CDZ Admin' },
    { key: 'Cantidad_CDZ_NOAdmin', label: 'Cantidad AI <br> CDZ No Admin' },
    { key: 'Cantidad_CDZ_INTERNACIONAL', label: 'Cantidad AI <br> CDZ Internacional' }
  ];

  const COLUMNS_DETALLADO = COLUMNS_RESUMEN.concat([
    { key: 'Tipo', label: 'Tipo' },
    { key: 'Pais', label: 'Pais' },
    { key: 'Estado', label: 'Estado' },
    { key: 'Fecha', label: 'Fecha' },
    { key: 'Pedido', label: 'Pedido' },
    { key: 'Factura', label: 'Factura' },
    { key: 'Cliente', label: 'Cliente' }
  ]);

  function onRequest(context) {
    try {
      const req = context.request;
      const res = context.response;
      const action = (req.parameters.action || '').toLowerCase();

      if (action === 'search') {
        const filters = extractFilters(req.parameters);
        const result = runSearch(filters);
        res.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
        res.write(JSON.stringify({ ok: true, ...result }));
        return;
      }

      const form = ui.createForm({ title: TITLE });
      const htmlFld = form.addField({
        id: 'custpage_html',
        type: ui.FieldType.INLINEHTML,
        label: 'HTML'
      });
      htmlFld.defaultValue = buildHtml(req.url);
      res.writePage(form);
    } catch (e) {
      const msg = (e && e.message) ? e.message : String(e);
      log.error('Reporte PostMortem', msg);
      context.response.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
      context.response.write(JSON.stringify({ ok: false, message: msg }));
    }
  }

  function buildHtml(suiteletUrl) {
    return `
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css">
<link rel="stylesheet" href="https://cdn.datatables.net/2.0.8/css/dataTables.bootstrap5.min.css">
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif !important; }
  .pm-wrap { max-width: 1250px; margin: 0 auto; padding: 16px; }
  .pm-card { border-radius: 14px !important; border: 1px solid #e5e7eb !important; }
  .pm-table th { white-space: nowrap; background:rgb(54, 153, 199) !important; color: #fff !important; }
  .pm-table-scroll { width: 100%; overflow-x: visible; }
  #tblResultados_wrapper .dt-paging ul.pagination {
    display: flex !important;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
    list-style: none !important;
    padding-left: 0 !important;
    margin: .75rem 0 0 !important;
  }
  #tblResultados_wrapper .dt-paging ul.pagination > li {
    display: inline-block !important;
    list-style: none !important;
  }
  #tblResultados_wrapper .dt-paging ul.pagination > li::marker {
    content: '' !important;
  }
  #tblResultados_wrapper .dt-paging .page-link {
    min-width: 30px;
    padding: 3px 9px !important;
    font-size: 12px !important;
    line-height: 1.25 !important;
    border-radius: 4px !important;
  }
</style>

<div class="pm-wrap">
  <div class="card pm-card mb-3">
    <div class="card-body">
      <div class="row g-3">
        <div class="col-12 col-md-3">
          <label class="form-label">Fecha Inicio</label>
          <input id="fecha_inicio" data-pm-filter="1" type="date" class="form-control">
        </div>
        <div class="col-12 col-md-3">
          <label class="form-label">Fecha Fin</label>
          <input id="fecha_fin" data-pm-filter="1" type="date" class="form-control">
        </div>
        <div class="col-12 col-md-2">
          <label class="form-label">Codigo</label>
          <input id="codigo" data-pm-filter="1" type="text" class="form-control" placeholder="Escribe...">
        </div>
        <div class="col-12 col-md-2">
          <label class="form-label">Numero de Cliente</label>
          <input id="numero_cliente" data-pm-filter="1" type="text" class="form-control" placeholder="Escribe...">
        </div>
        <div class="col-12 col-md-2">
          <label class="form-label">Tipo de Reporte</label>
          <select id="tipo_reporte" data-pm-filter="1" class="form-select">
            <option value="resumen">Resumen</option>
            <option value="detallado">Detallado</option>
          </select>
        </div>
      </div>
      <div class="mt-3 d-flex gap-2">
        <button type="button" id="btnBuscar" class="btn btn-primary">Buscar</button>
        <button type="button" id="btnLimpiar" class="btn btn-outline-secondary">Limpiar</button>
      </div>
    </div>
  </div>

  <div class="card pm-card">
    <div class="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
      <strong class="mb-0">Resultados</strong>
      <button type="button" id="btnExportCsv" class="btn btn-sm btn-success">Exportar CSV</button>
    </div>
    <div class="card-body">
      <div id="pmTableHost" class="pm-table-scroll"></div>
    </div>
  </div>
</div>

<script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
<script src="https://cdn.datatables.net/2.0.8/js/dataTables.min.js"></script>
<script src="https://cdn.datatables.net/2.0.8/js/dataTables.bootstrap5.min.js"></script>
<script>
  try {
    if (typeof DataTable !== 'undefined' && DataTable.ext) DataTable.ext.errMode = 'none';
  } catch (e) {}
  const SUITELET_URL = (function() {
    try {
      const u = new URL(window.location.href);
      const script = u.searchParams.get('script');
      const deploy = u.searchParams.get('deploy');
      if (script && deploy) {
        return u.origin + '/app/site/hosting/scriptlet.nl?script=' + encodeURIComponent(script) + '&deploy=' + encodeURIComponent(deploy);
      }
      return u.href.split('#')[0];
    } catch (e) {
      return ${JSON.stringify(suiteletUrl)};
    }
  })();
  let dt = null;
  let currentColumns = [];

  const PM_IMPORTE_KEYS = ['Importe_AI_CDZ_Admin', 'Importe_AI_CDZ_NOAdmin', 'Importe_AI_CDZ_INTERNACIONAL'];

  function parseNumberLoose(val) {
    if (val == null || val === '') return null;
    let s = String(val).trim();
    if (!s) return null;
    s = s.replace(/\\$/g, '').replace(/\\s/g, '');
    const hasComma = s.indexOf(',') >= 0;
    const hasDot = s.indexOf('.') >= 0;
    if (hasComma && hasDot) s = s.replace(/,/g, '');
    else if (hasComma && !hasDot) s = s.replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  /** $ + miles con coma + 2 decimales con punto (ej. $1,234.56) */
  function formatMoney(val) {
    const n = parseNumberLoose(val);
    if (n === null) return '';
    const fixed = n.toFixed(2);
    const parts = fixed.split('.');
    const intPart = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
    return '$' + intPart + '.' + parts[1];
  }

  function currencyColumnIndexes(cols) {
    const idx = [];
    (cols || []).forEach(function(c, i) {
      if (PM_IMPORTE_KEYS.indexOf(c.key) !== -1) idx.push(i);
    });
    return idx;
  }

  function csvEscape(val) {
    const s = val == null ? '' : String(val);
    if (/[",\\n\\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportFilteredCsv() {
    if (!dt || !currentColumns.length) {
      Swal.fire({ icon: 'info', title: 'Sin datos', text: 'Realiza una busqueda primero.' });
      return;
    }
    const lines = [];
    lines.push(currentColumns.map(function(c) { return csvEscape(c.label); }).join(','));
    try {
      dt.rows({ search: 'applied' }).every(function() {
        const tr = this.node();
        if (!tr) return;
        const tds = tr.querySelectorAll('td');
        const vals = [];
        for (let i = 0; i < currentColumns.length; i++) {
          const txt = tds[i] ? String(tds[i].textContent || '').trim() : '';
          vals.push(csvEscape(txt));
        }
        lines.push(vals.join(','));
      });
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Exportar CSV', text: (e && e.message) ? e.message : String(e) });
      return;
    }
    const blob = new Blob(["\\uFEFF" + lines.join("\\r\\n")], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Reporte_PostMortem.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function getFilters() {
    const out = {};
    document.querySelectorAll('[data-pm-filter="1"]').forEach(el => out[el.id] = (el.value || '').trim());
    return out;
  }

  function clearFilters() {
    document.querySelectorAll('[data-pm-filter="1"]').forEach(el => {
      if (el.id === 'tipo_reporte') el.value = 'resumen';
      else el.value = '';
    });
  }

  function renderTable(columns, rows) {
    currentColumns = Array.isArray(columns) ? columns : [];

    if (dt) {
      try {
        dt.destroy();
      } catch (e) {}
      dt = null;
    }

    const host = document.getElementById('pmTableHost');
    if (!host) return;

    host.innerHTML = ''
      + '<table id="tblResultados" class="table table-sm table-hover pm-table w-100">'
      + '<thead></thead><tbody></tbody></table>';
    const table = document.getElementById('tblResultados');
    const thead = table.querySelector('thead');
    const tbody = table.querySelector('tbody');

    const trh = document.createElement('tr');
    currentColumns.forEach(function(c) {
      const th = document.createElement('th');
      th.innerHTML = c.label != null ? String(c.label) : '';
      trh.appendChild(th);
    });
    thead.appendChild(trh);

    (rows || []).forEach(function(row) {
      const trb = document.createElement('tr');
      currentColumns.forEach(function(c) {
        const td = document.createElement('td');
        td.textContent = row[c.key] != null ? String(row[c.key]) : '';
        trb.appendChild(td);
      });
      tbody.appendChild(trb);
    });

    if (currentColumns.length === 0) {
      return;
    }

    const dtOpts = {
      responsive: false,
      scrollX: true,
      pageLength: 5000,
      lengthMenu: [
        [1000, 3000, 5000],
        [1000, 3000, 5000]
      ],
      language: {
        search: 'Buscar:',
        lengthMenu: 'Mostrar _MENU_ registros',
        info: 'Mostrando _START_ a _END_ de _TOTAL_ registros',
        infoEmpty: 'Mostrando 0 a 0 de 0 registros',
        zeroRecords: 'No se encontraron resultados',
        emptyTable: 'No hay datos para mostrar',
        paginate: { first: 'Primero', previous: 'Anterior', next: 'Siguiente', last: 'Ultimo' }
      }
    };

    const curIdx = currencyColumnIndexes(currentColumns);
    if (curIdx.length) {
      dtOpts.columnDefs = [{
        targets: curIdx,
        render: function(data, type) {
          if (type === 'display' || type === 'filter') return formatMoney(data);
          if (type === 'sort' || type === 'type') {
            const n = parseNumberLoose(data);
            return n === null ? 0 : n;
          }
          return data;
        }
      }];
    }

    dt = new DataTable(table, dtOpts);
  }

  async function buscar() {
    const filtros = getFilters();
    if (!filtros.fecha_inicio || !filtros.fecha_fin) {
      Swal.fire({
        icon: 'warning',
        title: 'Fechas requeridas',
        text: 'Para evitar bloqueos, captura Fecha Inicio y Fecha Fin.'
      });
      return;
    }

    const loading = Swal.fire({
      title: 'Consultando...',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });
    try {
      const body = new URLSearchParams({ action: 'search', ...filtros });
      const timeoutMs = 90000; // 90s
      const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;

      const fetchPromise = fetch(SUITELET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
          try { if (controller) controller.abort(); } catch (e) {}
          reject(new Error('TIMEOUT_REQUEST'));
        }, timeoutMs);
      });

      const resp = await Promise.race([fetchPromise, timeoutPromise]);
      const contentType = (resp.headers.get('Content-Type') || '').toLowerCase();
      if (contentType.indexOf('application/json') === -1) {
        const text = await resp.text();
        const preview = text.length > 300 ? text.substring(0, 300) + '...' : text;
        throw new Error('El servidor no devolvio JSON. Inicio de respuesta: ' + preview);
      }
      const json = await resp.json();
      if (!json || !json.ok) throw new Error((json && json.message) ? json.message : 'Error al consultar.');
      renderTable(json.columns || [], json.rows || []);
      Swal.close();
    } catch (err) {
      Swal.close();
      const isAbort = (err && (err.name === 'AbortError' || String(err).toLowerCase().includes('abort')));
      const isTimeout = (err && (err.message === 'TIMEOUT_REQUEST' || String(err).toLowerCase().includes('timeout')));
      if (isTimeout) {
        Swal.fire({ icon: 'error', title: 'Tiempo de espera agotado', text: 'La consulta tardo demasiado. Reduce el rango de fechas o usa mas filtros.' });
        return;
      }
      if (isAbort) {
        Swal.fire({ icon: 'error', title: 'Tiempo de espera agotado', text: 'La consulta tardo demasiado. Intenta de nuevo o reduce el rango de fechas.' });
        return;
      }
      Swal.fire({ icon: 'error', title: 'Error', text: (err && err.message) ? err.message : String(err) });
    }
  }

  document.getElementById('btnBuscar').addEventListener('click', (ev) => {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    buscar();
  });
  document.getElementById('btnLimpiar').addEventListener('click', (ev) => {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    clearFilters();
    renderTable([], []);
  });
  document.getElementById('btnExportCsv').addEventListener('click', (ev) => {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    exportFilteredCsv();
  });
  renderTable([], []);
</script>
`;
  }

  function extractFilters(p) {
    return {
      fecha_inicio: p.fecha_inicio || '',
      fecha_fin: p.fecha_fin || '',
      codigo: p.codigo || '',
      numero_cliente: p.numero_cliente || '',
      tipo_reporte: (p.tipo_reporte || 'resumen').toLowerCase()
    };
  }

  const ORDER_TYPE_SQL = 'a.custbodycustomlist_zrmt_tipo_de_orden';
  const ORDER_TYPE_DF_SQL = 'BUILTIN.DF(a.custbodycustomlist_zrmt_tipo_de_orden)';
  const STATUS_SQL = [
    'CASE',
    '  WHEN ' + ORDER_TYPE_SQL + ' IN (11, 13, 15, 17, 22, 28, 29, 30, 31, 32, 33, 34, 37, 38, 69, 70) THEN \'CATALOGO\'',
    '  WHEN ' + ORDER_TYPE_SQL + ' IN (60, 62) THEN \'INCENTIVOS\'',
    '  WHEN ' + ORDER_TYPE_SQL + ' IN (39, 40) THEN \'NVOS NEG\'',
    '  ELSE \'NO APLICA\'',
    'END'
  ].join(' ');
  const SIGN_SQL = "(CASE WHEN a.recordtype = 'creditmemo' THEN -1 ELSE 1 END)";
  const AMOUNT_SQL = '(ABS(CASE WHEN NVL(d.rate, 0) != 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1))';
  const CUSTOMER_ADMIN_SQL = '(c.custentitysubcatego_zermat_alta_cliente_ = 3 AND (c.category IS NULL OR c.category != 2))';
  const CUSTOMER_NOADMIN_SQL = '((c.custentitysubcatego_zermat_alta_cliente_ IS NULL OR c.custentitysubcatego_zermat_alta_cliente_ != 3) AND (c.category IS NULL OR c.category != 2))';
  const CUSTOMER_INTERNATIONAL_SQL = '(c.category = 2)';

  function runSearch(filters) {
    const isDetallado = filters.tipo_reporte === 'detallado';
    const sql = isDetallado ? buildDetalladoSql(filters) : buildResumenSql(filters);
    const cols = isDetallado ? COLUMNS_DETALLADO : COLUMNS_RESUMEN;
    const rows = runSuiteQL(sql, cols.map(c => c.key));
    return { columns: cols, rows };
  }

  function buildResumenSql_bkp(filters) {
    const where = buildCommonWhere(filters);
    return [
      'SELECT',
      '  BUILTIN.DF(c.category) AS categoria,',
      '  e.itemid AS codigo,',
      '  e.displayname AS descripcion,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ = 3 THEN ABS(CASE WHEN NVL(d.rate, 0) > 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1) ELSE 0 END) AS Importe_AI_CDZ_Admin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ NOT IN (3, 8, 10, 11) OR c.custentitysubcatego_zermat_alta_cliente_ IS NULL THEN ABS(CASE WHEN NVL(d.rate, 0) > 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1) ELSE 0 END) AS Importe_AI_CDZ_NOAdmin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ IN (8, 10, 11) THEN ABS(CASE WHEN NVL(d.rate, 0) > 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1) ELSE 0 END) AS Importe_AI_CDZ_INTERNACIONAL,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ = 3 THEN ABS(NVL(d.quantity, 0)) ELSE 0 END) AS Cantidad_CDZ_Admin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ NOT IN (3, 8, 10, 11) OR c.custentitysubcatego_zermat_alta_cliente_ IS NULL THEN ABS(NVL(d.quantity, 0)) ELSE 0 END) AS Cantidad_CDZ_NOAdmin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ IN (8, 10, 11) THEN ABS(NVL(d.quantity, 0)) ELSE 0 END) AS Cantidad_CDZ_INTERNACIONAL',
      'FROM transaction a',
      'INNER JOIN TransactionShippingAddress b ON b.NKey = a.ShippingAddress',
      'LEFT JOIN customer c ON a.entity = c.id',
      'LEFT JOIN TransactionLine d ON a.id = d.transaction',
      'LEFT JOIN transaction f ON d.createdfrom = f.id',
      'LEFT JOIN item e ON d.item = e.id',
      where,
      'GROUP BY BUILTIN.DF(c.category), e.itemid, e.displayname',
      'ORDER BY categoria, codigo'
    ].join('\n');
  }

  function buildDetalladoSql_bkp(filters) {
    const where = buildCommonWhere(filters);
    return [
      'SELECT',
      '  BUILTIN.DF(c.category) AS categoria,',
      '  e.itemid AS codigo,',
      '  e.displayname AS descripcion,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ = 3 THEN ABS(CASE WHEN NVL(d.rate, 0) > 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1) ELSE 0 END) AS Importe_AI_CDZ_Admin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ NOT IN (3, 8, 10, 11) OR c.custentitysubcatego_zermat_alta_cliente_ IS NULL THEN ABS(CASE WHEN NVL(d.rate, 0) > 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1) ELSE 0 END) AS Importe_AI_CDZ_NOAdmin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ IN (8, 10, 11) THEN ABS(CASE WHEN NVL(d.rate, 0) > 0 THEN d.rate * d.quantity WHEN NVL(d.netamount, 0) != 0 THEN d.netamount * d.quantity ELSE 0 END) / NVL(a.exchangerate, 1) ELSE 0 END) AS Importe_AI_CDZ_INTERNACIONAL,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ = 3 THEN ABS(NVL(d.quantity, 0)) ELSE 0 END) AS Cantidad_CDZ_Admin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ NOT IN (3, 8, 10, 11) OR c.custentitysubcatego_zermat_alta_cliente_ IS NULL THEN ABS(NVL(d.quantity, 0)) ELSE 0 END) AS Cantidad_CDZ_NOAdmin,',
      '  SUM(CASE WHEN c.custentitysubcatego_zermat_alta_cliente_ IN (8, 10, 11) THEN ABS(NVL(d.quantity, 0)) ELSE 0 END) AS Cantidad_CDZ_INTERNACIONAL,',
      '  BUILTIN.DF(f.custbodycustomlist_zrmt_tipo_de_orden) AS Tipo,',
      '  v.name AS Pais,',
      '  z.fullname AS Estado,',
      "  TO_CHAR(a.trandate, 'DD-MON-YYYY') AS Fecha,",
      '  f.tranid AS Pedido,',
      '  a.tranid AS Factura,',
      "  c.entityid || ' ' || c.companyname AS Cliente",
      'FROM transaction a',
      'INNER JOIN TransactionShippingAddress b ON b.NKey = a.ShippingAddress',
      'LEFT JOIN country v on b.country = v.id ',
      'LEFT JOIN state z on b.state = z.shortname ',
      'LEFT JOIN customer c ON a.entity = c.id ',
      'LEFT JOIN TransactionLine d ON a.id = d.transaction',
      'LEFT JOIN transaction f ON d.createdfrom = f.id',
      'LEFT JOIN item e ON d.item = e.id',
      where,
      'GROUP BY BUILTIN.DF(c.category), e.itemid, e.displayname, BUILTIN.DF(f.custbodycustomlist_zrmt_tipo_de_orden), v.name, z.fullname, a.trandate, f.tranid, a.tranid, c.entityid, c.companyname',
      'ORDER BY categoria, codigo, Fecha, Factura'
    ].join('\n');
  }

  function buildResumenSql(filters) {
    const where = buildCommonWhere(filters);
  
    return [
      'SELECT',
      '  ' + STATUS_SQL + ' AS categoria,',
      '  e.itemid AS codigo,',
      '  e.displayname AS descripcion,',
  
      // IMPORTES
      '  SUM(CASE WHEN ' + CUSTOMER_ADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ' + AMOUNT_SQL,
      '  ELSE 0 END) AS Importe_AI_CDZ_Admin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_NOADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ' + AMOUNT_SQL,
      '  ELSE 0 END) AS Importe_AI_CDZ_NOAdmin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_INTERNATIONAL_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ' + AMOUNT_SQL,
      '  ELSE 0 END) AS Importe_AI_CDZ_INTERNACIONAL,',
  
      // CANTIDADES
      '  SUM(CASE WHEN ' + CUSTOMER_ADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ABS(NVL(d.quantity, 0))',
      '  ELSE 0 END) AS Cantidad_CDZ_Admin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_NOADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ABS(NVL(d.quantity, 0))',
      '  ELSE 0 END) AS Cantidad_CDZ_NOAdmin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_INTERNATIONAL_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ABS(NVL(d.quantity, 0))',
      '  ELSE 0 END) AS Cantidad_CDZ_INTERNACIONAL',
  
      'FROM transaction a',
      'INNER JOIN TransactionShippingAddress b ON b.NKey = a.ShippingAddress',
      'LEFT JOIN customer c ON a.entity = c.id',
      'LEFT JOIN TransactionLine d ON a.id = d.transaction',
      'LEFT JOIN transaction f ON d.createdfrom = f.id',
      'LEFT JOIN item e ON d.item = e.id',
      where,
  
      'GROUP BY ' + STATUS_SQL + ', e.itemid, e.displayname',
      'ORDER BY categoria, codigo'
    ].join('\n');
  }

  function buildDetalladoSql(filters) {
    const where = buildCommonWhere(filters);
  
    return [
      'SELECT',
      '  ' + STATUS_SQL + ' AS categoria,',
      '  e.itemid AS codigo,',
      '  e.displayname AS descripcion,',
  
      // IMPORTES
      '  SUM(CASE WHEN ' + CUSTOMER_ADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ' + AMOUNT_SQL,
      '  ELSE 0 END) AS Importe_AI_CDZ_Admin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_NOADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ' + AMOUNT_SQL,
      '  ELSE 0 END) AS Importe_AI_CDZ_NOAdmin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_INTERNATIONAL_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ' + AMOUNT_SQL,
      '  ELSE 0 END) AS Importe_AI_CDZ_INTERNACIONAL,',
  
      // CANTIDADES
      '  SUM(CASE WHEN ' + CUSTOMER_ADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ABS(NVL(d.quantity, 0))',
      '  ELSE 0 END) AS Cantidad_CDZ_Admin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_NOADMIN_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ABS(NVL(d.quantity, 0))',
      '  ELSE 0 END) AS Cantidad_CDZ_NOAdmin,',
  
      '  SUM(CASE WHEN ' + CUSTOMER_INTERNATIONAL_SQL + ' THEN',
      '    ' + SIGN_SQL + ' * ABS(NVL(d.quantity, 0))',
      '  ELSE 0 END) AS Cantidad_CDZ_INTERNACIONAL,',
  
      // DETALLE
      '  ' + ORDER_TYPE_DF_SQL + ' AS Tipo,',
      '  v.name AS Pais,',
      '  z.fullname AS Estado,',
      "  TO_CHAR(a.trandate, 'DD-MON-YYYY') AS Fecha,",
      '  f.tranid AS Pedido,',
      '  a.tranid AS Factura,',
      "  c.entityid || ' ' || c.companyname AS Cliente",
  
      'FROM transaction a',
      'INNER JOIN TransactionShippingAddress b ON b.NKey = a.ShippingAddress',
      'LEFT JOIN country v on b.country = v.id',
      'LEFT JOIN state z on b.state = z.shortname',
      'LEFT JOIN customer c ON a.entity = c.id',
      'LEFT JOIN TransactionLine d ON a.id = d.transaction',
      'LEFT JOIN transaction f ON d.createdfrom = f.id',
      'LEFT JOIN item e ON d.item = e.id',
      where,
  
      'GROUP BY ' + STATUS_SQL + ', e.itemid, e.displayname, ' + ORDER_TYPE_DF_SQL + ', v.name, z.fullname, a.trandate, f.tranid, a.tranid, c.entityid, c.companyname',
      'ORDER BY categoria, codigo, Fecha, Factura'
    ].join('\n');
  }

  function buildCommonWhere(filters) {
    const parts = [
      "a.recordtype IN ('invoice','creditmemo')",
      "d.taxline = 'F'",
      "d.iscogs = 'F'",
      'd.linesequencenumber > 0',
      '(ABS(NVL(d.rate, 0)) > 0 OR ABS(NVL(d.netamount, 0)) > 0)'
    ];
    const fechaInicio = safeDate(filters.fecha_inicio);
    const fechaFin = safeDate(filters.fecha_fin);
    if (fechaInicio) parts.push("a.trandate >= TO_DATE('" + fechaInicio + "', 'YYYY-MM-DD')");
    if (fechaFin) parts.push("a.trandate <= TO_DATE('" + fechaFin + "', 'YYYY-MM-DD')");
    if (filters.codigo) parts.push("e.itemid LIKE '%" + safeSqlLike(filters.codigo) + "%'");
    if (filters.numero_cliente) parts.push("c.entityid LIKE '%" + safeSqlLike(filters.numero_cliente) + "%'");
    return 'WHERE ' + parts.join('\n  AND ');
  }

  /**
   * Extrae filas de una página de runSuiteQLPaged. En muchos entornos
   * los datos vienen en page.pagedData.data, no como page.data array.
   */
  function extractSuiteQLPageData(page) {
    let pageData = [];
    if (page && page.pagedData && page.pagedData.data && Array.isArray(page.pagedData.data)) {
      pageData = page.pagedData.data;
    } else if (page && page.data) {
      if (Array.isArray(page.data)) {
        pageData = page.data;
      } else if (typeof page.data.forEach === 'function') {
        page.data.forEach(r => { pageData.push(r); });
      } else {
        try {
          const it = (typeof page.data.iterator === 'function') ? page.data.iterator() : page.data;
          if (it && typeof it.next === 'function') {
            let n;
            while ((n = it.next()) && !n.done) pageData.push(n.value);
          }
        } catch (iterErr) {
          log.error('PostMortem extractSuiteQLPageData', (iterErr && iterErr.message) ? iterErr.message : String(iterErr));
        }
      }
    }
    return pageData;
  }

  function suiteQLRowToObject(row, keys) {
    const obj = {};
    if (!row) return obj;
    for (let k = 0; k < keys.length; k++) {
      const keyName = keys[k];
      let v;
      if (row.values != null && Array.isArray(row.values) && k < row.values.length) {
        v = row.values[k];
      } else if (typeof row.getValue === 'function') {
        try { v = row.getValue(k); } catch (e1) { /* ignore */ }
        if (v === undefined || v === null) {
          try { v = row.getValue({ name: keyName }); } catch (e2) { /* ignore */ }
        }
      } else if (row[keyName] !== undefined) {
        v = row[keyName];
      }
      obj[keyName] = (v !== undefined && v !== null) ? v : '';
    }
    return obj;
  }

  function runSuiteQL(sql, keys) {
    //log.audit('runSuiteQL', sql);
    const rows = [];
    const paged = query.runSuiteQLPaged({ query: sql, pageSize: 1000 });
    const pageRanges = (paged && paged.pageRanges) ? paged.pageRanges : [];
    for (let i = 0; i < pageRanges.length; i++) {
      const pageIndex = (pageRanges[i] && pageRanges[i].index != null) ? pageRanges[i].index : i;
      const page = paged.fetch({ index: pageIndex });
      const pageData = extractSuiteQLPageData(page);
      for (let j = 0; j < pageData.length; j++) {
        rows.push(suiteQLRowToObject(pageData[j], keys));
      }
    }
    return rows;
  }

  function safeDate(v) {
    if (!v || typeof v !== 'string') return '';
    const s = v.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  }

  function safeSqlLike(v) {
    return String(v || '').replace(/'/g, "''").replace(/\\/g, '\\\\');
  }

  return { onRequest };
});
