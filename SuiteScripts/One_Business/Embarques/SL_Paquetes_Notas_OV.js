/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/ui/serverWidget', 'N/query', 'N/record', 'N/runtime', 'N/log', 'N/render'], (
  ui,
  query,
  record,
  runtime,
  log,
  render
) => {
  const TITLE = 'Generador de Embarques Zermat';

  function onRequest(context) {
    const req = context.request;
    const res = context.response;

    try {
      const state = extractState(req.parameters);
      const action = state.action;

      if (action === 'search') {
        const rows = runSalesOrderSearch(state);
        writeJson(res, { ok: true, rows: rows });
        return;
      }

      if (action === 'create') {
        const result = createPackageFromSelection(state);
        writeJson(res, result);
        return;
      }

      if (action === 'print') {
        const printData = buildPrintDataFromState(state);
        const pdfFile = formatodeImpresion(printData);
        pdfFile.name = 'Embarque_Preview_' + Date.now() + '.pdf';
        res.writeFile({
          file: pdfFile,
          isInline: true
        });
        return;
      }

      const rows = [];
      const customerOptions = loadCustomerOptions();
      const form = buildForm(state, rows, customerOptions);
      res.writePage(form);
    } catch (e) {
      log.error({ title: 'SL_Paquetes_Notas_OV - Error', details: e });
      const action = String(req.parameters.action || req.parameters.custpage_action || '').toLowerCase();
      if (action === 'search' || action === 'create') {
        writeJson(res, {
          ok: false,
          message: 'Se produjo un error: ' + ((e && e.message) ? e.message : String(e))
        });
        return;
      }
      res.write('<h3>Error al procesar la solicitud</h3><pre>' + escapeHtml((e && e.message) ? e.message : String(e)) + '</pre>');
    }
  }

  function extractState(params) {
    return {
      action: String(params.action || params.custpage_action || '').toLowerCase(),
      fechaDesde: safeDate(params.f_fecha_desde),
      fechaHasta: safeDate(params.f_fecha_hasta),
      cliente: String(params.f_cliente || '').trim(),
      selectedOvs: String(params.selected_ovs || params.custpage_selected_ovs || '').trim(),
      transportista: String(params.transportista || params.custpage_transportista || '').trim(),
      placa: String(params.placa || params.custpage_placa || '').trim(),
      tipoUnidad: String(params.tipo_unidad || params.custpage_tipo_unidad || '').trim(),
      chofer: String(params.chofer || params.custpage_chofer || '').trim(),
      salida: String(params.salida || params.custpage_salida || '').trim(),
      extrasJson: String(params.extras_json || params.custpage_extras_json || '').trim(),
      messageType: String(params.custpage_msg_type || '').trim(),
      message: String(params.custpage_msg || '').trim()
    };
  }

  function buildForm(state, rows, customerOptions) {
    const form = ui.createForm({ title: TITLE });

    addHiddenField(form, 'custpage_action', state.action);
    addHiddenField(form, 'custpage_selected_ovs', state.selectedOvs);
    addHiddenField(form, 'custpage_transportista', state.transportista);
    addHiddenField(form, 'custpage_salida', state.salida);
    addHiddenField(form, 'custpage_msg_type', state.messageType || '');
    addHiddenField(form, 'custpage_msg', state.message || '');

    const htmlFld = form.addField({
      id: 'custpage_html',
      type: ui.FieldType.INLINEHTML,
      label: 'HTML'
    });
    htmlFld.defaultValue = buildInlineHtml(state, rows, customerOptions);
    return form;
  }

  function addHiddenField(form, id, value) {
    const fld = form.addField({
      id: id,
      type: ui.FieldType.TEXT,
      label: id
    });
    fld.updateDisplayType({ displayType: ui.FieldDisplayType.HIDDEN });
    fld.defaultValue = value != null ? String(value) : '';
    return fld;
  }

  function runSalesOrderSearch(filters) {
    const whereParts = [
      "so.recordtype = 'salesorder'",
      "NOT EXISTS (SELECT 1 FROM customrecord_paquete_notas_det det WHERE det.custrecord_ov = Fulfillment.id)"
    ];
    const params = [];

    if (filters.fechaDesde) {
      whereParts.push("Fulfillment.trandate >= TO_DATE(?, 'YYYY-MM-DD')");
      params.push(filters.fechaDesde);
    }
    if (filters.fechaHasta) {
      whereParts.push("Fulfillment.trandate <= TO_DATE(?, 'YYYY-MM-DD')");
      params.push(filters.fechaHasta);
    }
    if (filters.cliente) {
      whereParts.push('so.entity = ?');
      params.push(Number(filters.cliente));
    }

    const sql = [
      'SELECT',
      '  Fulfillment.id AS ov_id,',
      "  TO_CHAR(Fulfillment.trandate, 'YYYY-MM-DD') AS fecha,",
      '  Fulfillment.tranid AS fulfillment,',
      '  BUILTIN.DF(so.entity) AS cliente,',
      '  so.tranid AS so_num,',
      '  0 AS pallets,',
      '  NVL(SP.num_cajas, 0) AS num_cajas,',
      '  NVL(SP.peso, 0) AS peso,',
      '  SUM(ABS(IFL.quantity)) AS num_pzas,',
      '  BUILTIN.DF(so.custbodycustomlist_zrmt_tipo_de_orden) AS tipo,',
      "  'Domicilio' AS envio,",
      '  NVL(b.city, BUILTIN.DF(b.country)) AS direcc,',
      '  SUM(ABS(IFL.quantity) * NVL(SOL.rate, 0)) AS total',
      'FROM itemFulfillment Fulfillment',
      'LEFT JOIN (',
      '  SELECT',
      '    itemfulfillment,',
      '    COUNT(*) AS num_cajas,',
      '    SUM(weightinlbs) AS peso',
      '  FROM ShipmentPackage',
      '  GROUP BY itemfulfillment',
      ') SP ON SP.itemfulfillment = Fulfillment.id',
      'LEFT JOIN TransactionLine IFL ON IFL.transaction = Fulfillment.id AND IFL.quantity > 0',
      'LEFT JOIN transaction so ON Fulfillment.createdFrom = so.id',
      "LEFT JOIN TransactionLine SOL ON SOL.transaction = so.id AND SOL.item = IFL.item AND SOL.taxline = 'F' AND SOL.iscogs = 'F' AND SOL.transactiondiscount = 'F' AND SOL.linesequencenumber > 0",
      'LEFT JOIN customer c ON so.entity = c.id',
      'LEFT JOIN EntityAddress b ON c.DefaultShippingAddress = b.nKey',
      'WHERE ' + whereParts.join('\n  AND '),
      'GROUP BY',
      '  Fulfillment.id,',
      '  Fulfillment.trandate,',
      '  Fulfillment.tranid,',
      '  BUILTIN.DF(so.entity),',
      '  so.tranid,',
      '  BUILTIN.DF(so.custbodycustomlist_zrmt_tipo_de_orden),',
      '  NVL(b.city, BUILTIN.DF(b.country)),',
      '  SP.num_cajas,',
      '  SP.peso',
      'ORDER BY BUILTIN.DF(so.entity) DESC, Fulfillment.trandate DESC'
    ].join('\n');

    const rows = [];
    const paged = query.runSuiteQLPaged({
      query: sql,
      params: params,
      pageSize: 500
    });
    const ranges = paged.pageRanges || [];

    for (let i = 0; i < ranges.length; i++) {
      const page = paged.fetch({ index: ranges[i].index });
      const pageData = extractSuiteQLPageData(page);
      for (let j = 0; j < pageData.length; j++) {
        const row = pageData[j];
        rows.push({
          ovId: valueOrEmpty(getSuiteQLRowValue(row, 0)),
          fecha: valueOrEmpty(getSuiteQLRowValue(row, 1)),
          fulfillment: valueOrEmpty(getSuiteQLRowValue(row, 2)),
          cliente: valueOrEmpty(getSuiteQLRowValue(row, 3)),
          soNum: valueOrEmpty(getSuiteQLRowValue(row, 4)),
          pallets: valueOrEmpty(getSuiteQLRowValue(row, 5)),
          numCajas: valueOrEmpty(getSuiteQLRowValue(row, 6)),
          peso: formatAmount(getSuiteQLRowValue(row, 7)),
          numPzas: valueOrEmpty(getSuiteQLRowValue(row, 8)),
          tipo: valueOrEmpty(getSuiteQLRowValue(row, 9)),
          poblacion: valueOrEmpty(getSuiteQLRowValue(row, 10)),
          envio: valueOrEmpty(getSuiteQLRowValue(row, 11)),
          total: formatAmount(getSuiteQLRowValue(row, 12))
        });
      }
    }
    return rows;
  }

  /**
   * Filas de runSuiteQLPaged + fetch: a menudo page.data es un iterador (no Array ni forEach).
   * Patrón alineado con Reporte_PostMortem / B1 Reporte_clientes_v2.
   */
  function extractSuiteQLPageData(page) {
    const out = [];
    if (!page) return out;
    if (page.pagedData && page.pagedData.data && Array.isArray(page.pagedData.data)) {
      return page.pagedData.data;
    }
    let data = page.data;
    if (!data && page.value && page.value.data) {
      data = page.value.data;
    }
    if (!data) return out;
    if (Array.isArray(data)) return data;
    if (typeof data.forEach === 'function') {
      data.forEach((r) => out.push(r));
      return out;
    }
    try {
      const it = (typeof data.iterator === 'function') ? data.iterator() : data;
      if (it && typeof it.each === 'function') {
        it.each((row) => {
          out.push(row);
          return true;
        });
      } else if (it && typeof it.next === 'function') {
        let n;
        while ((n = it.next()) && !n.done) out.push(n.value);
      }
    } catch (iterErr) {
      log.error({
        title: 'extractSuiteQLPageData',
        details: (iterErr && iterErr.message) ? iterErr.message : String(iterErr)
      });
    }
    return out;
  }

  function getSuiteQLRowValue(row, colIndex) {
    if (row == null) return '';
    if (row.values != null && Array.isArray(row.values) && colIndex < row.values.length) {
      return row.values[colIndex];
    }
    const inner = row.value && typeof row.value.getValue === 'function' ? row.value : null;
    if (inner) {
      try {
        return inner.getValue(colIndex);
      } catch (e1) { /* ignore */ }
    }
    if (typeof row.getValue === 'function') {
      try {
        return row.getValue(colIndex);
      } catch (e2) { /* ignore */ }
    }
    return '';
  }

  function createPackageFromSelection(state) {
    const selectedOvIds = parseSelectedOvIds(state.selectedOvs || '');
    const extras = parseExtras(state.extrasJson || '');

    if (!selectedOvIds.length) {
      return { ok: false, message: 'Selecciona al menos un envio para crear el embarque.' };
    }
    if (!state.transportista) {
      return { ok: false, message: 'El transportista es obligatorio.' };
    }
    if (!state.placa) {
      return { ok: false, message: 'La placa es obligatoria.' };
    }
    if (!state.tipoUnidad) {
      return { ok: false, message: 'El tipo de unidad es obligatorio.' };
    }
    if (!state.chofer) {
      return { ok: false, message: 'El chofer es obligatorio.' };
    }
    if (!state.salida) {
      return { ok: false, message: 'La hora de salida es obligatoria.' };
    }

    const salidaDate = parseDateTimeLocal(state.salida);
    if (!salidaDate) {
      return { ok: false, message: 'Formato inválido de hora de salida.' };
    }

    try {
      const now = new Date();
      const userId = runtime.getCurrentUser().id;

      const headerRec = record.create({
        type: 'customrecord_paquete_notas',
        isDynamic: false
      });

      headerRec.setValue({ fieldId: 'name', value: buildPackageName(now) });
      headerRec.setValue({ fieldId: 'custrecord_fechag', value: now });
      //headerRec.setValue({ fieldId: 'custrecord_usuariog', value: Number(userId) });
      headerRec.setValue({ fieldId: 'custrecord_transportistag', value: state.transportista });
      headerRec.setValue({ fieldId: 'custrecord_placas', value: state.placa });
      headerRec.setValue({ fieldId: 'custrecord_unidadc', value: state.tipoUnidad });
      headerRec.setValue({ fieldId: 'custrecord_chofer', value: state.chofer });
      headerRec.setValue({ fieldId: 'custrecord_salidag', value: salidaDate });

      const embarqueId = headerRec.save({
        enableSourcing: true,
        ignoreMandatoryFields: false
      });

      for (let i = 0; i < selectedOvIds.length; i++) {
        const detailRec = record.create({
          type: 'customrecord_paquete_notas_det',
          isDynamic: false
        });
        detailRec.setValue({ fieldId: 'custrecord_embarque', value: Number(embarqueId) });
        detailRec.setValue({ fieldId: 'custrecord_ov', value: Number(selectedOvIds[i]) });
        detailRec.save({
          enableSourcing: true,
          ignoreMandatoryFields: false
        });
      }

      for (let i = 0; i < extras.length; i++) {
        const extra = extras[i];
        const extraRec = record.create({
          type: 'customrecord_embarques_extras',
          isDynamic: false
        });
        extraRec.setValue({ fieldId: 'custrecord_main_extra', value: Number(embarqueId) });
        extraRec.setValue({ fieldId: 'custrecord_numero_extra', value: Number(extra.numero) });
        extraRec.setValue({ fieldId: 'custrecord_cte_extra', value: Number(extra.clienteId) });
        extraRec.setValue({ fieldId: 'custrecord_observaciones_extra', value: extra.observaciones });
        extraRec.save({
          enableSourcing: true,
          ignoreMandatoryFields: false
        });
      }

      log.audit({
        title: 'Embarque creado',
        details: JSON.stringify({
          embarqueId: embarqueId,
          transportista: state.transportista,
          placa: state.placa,
          tipoUnidad: state.tipoUnidad,
          chofer: state.chofer,
          salida: state.salida,
          totalOVs: selectedOvIds.length,
          totalExtras: extras.length
        })
      });

      return {
        ok: true,
        message: 'Embarque creado correctamente. ID: ' + embarqueId + '. Envios agregados: ' + selectedOvIds.length + '. Cajas extras: ' + extras.length
      };
    } catch (e) {
      log.error({ title: 'createPackageFromSelection', details: e });
      return {
        ok: false,
        message: 'No fue posible crear el embarque: ' + ((e && e.message) ? e.message : String(e))
      };
    }
  }

  function loadCustomerOptions() {
    const options = [];
    const sql = [
      'SELECT',
      '  c.id AS id,',
      "  NVL(c.entityid, '') || ' - ' || NVL(c.companyname, NVL(c.altname, '')) AS nombre",
      'FROM customer c',
      "WHERE c.isinactive = 'F'",
      'ORDER BY nombre ASC'
    ].join('\n');

    try {
      const paged = query.runSuiteQLPaged({
        query: sql,
        pageSize: 500
      });
      const ranges = paged.pageRanges || [];
      for (let i = 0; i < ranges.length; i++) {
        const page = paged.fetch({ index: ranges[i].index });
        const pageData = extractSuiteQLPageData(page);
        for (let j = 0; j < pageData.length; j++) {
          const row = pageData[j];
          options.push({
            id: valueOrEmpty(getSuiteQLRowValue(row, 0)),
            name: valueOrEmpty(getSuiteQLRowValue(row, 1))
          });
        }
      }
    } catch (e) {
      log.error({ title: 'loadCustomerOptions', details: e });
    }

    return options;
  }

  function buildInlineHtml(state, rows, customerOptions) {
    const optionsHtml = buildCustomerOptionsHtml(customerOptions, state.cliente);
    const tableBodyHtml = buildRowsHtml(rows);
    const resultCount = Array.isArray(rows) ? rows.length : 0;

    return `
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css">
    <link rel="stylesheet" href="https://cdn.datatables.net/2.0.8/css/dataTables.bootstrap5.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/select2-bootstrap-5-theme@1.3.0/dist/select2-bootstrap-5-theme.min.css">
    <style>
      .pkg-wrap { max-width: 1260px; margin: 0 auto; padding: 14px 10px 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
      .pkg-card { border: 1px solid #e5e7eb; border-radius: 14px; }
      .pkg-title { font-weight: 700; color: #1f2937; }
      .pkg-table-wrap { width: 100%; overflow-x: auto; border: 1px solid #e5e7eb; border-radius: 10px; }
      .pkg-table th { white-space: nowrap; background: #0d6efd !important; color: #fff !important; }
      .pkg-table td { vertical-align: middle; white-space: nowrap; }
      .select2-container { width: 100% !important; }
      .select2-container--bootstrap-5 .select2-selection { min-height: 38px; }
      /* Modal Generar Embarque (SweetAlert2) — compacto */
      .pkg-embarque-popup.swal2-popup {
        width: min(560px, 96vw) !important;
        padding: 0.55rem 0.75rem 0.7rem !important;
        border-radius: 10px !important;
      }
      .pkg-embarque-popup .swal2-title {
        font-size: 1rem !important;
        font-weight: 600 !important;
        padding: 0 !important;
        margin: 0 0 0.35rem !important;
        line-height: 1.25 !important;
      }
      .pkg-embarque-popup .swal2-html-container {
        margin: 0.2rem 0 0.35rem !important;
        padding: 0 !important;
        font-size: 0.8125rem !important;
      }
      .pkg-embarque-popup .swal2-validation-message {
        margin-top: 0.35rem !important;
        font-size: 0.75rem !important;
      }
      .pkg-embarque-popup .pkg-embarque-fields label {
        display: block;
        font-size: 0.75rem;
        font-weight: 600;
        margin: 0.35rem 0 0.15rem;
        color: #374151;
      }
      .pkg-embarque-popup .pkg-embarque-fields label:first-child { margin-top: 0; }
      .pkg-embarque-popup .pkg-embarque-fields .swal2-input {
        width: 100% !important;
        margin: 0 !important;
        height: 2.25rem !important;
        min-height: 0 !important;
        padding: 0.3rem 0.45rem !important;
        font-size: 0.875rem !important;
        box-sizing: border-box !important;
      }
      .pkg-embarque-popup .swal2-actions {
        margin: 0.45rem 0 0 !important;
        gap: 0.35rem !important;
      }
      .pkg-embarque-popup .swal2-styled {
        padding: 0.32rem 0.75rem !important;
        font-size: 0.8125rem !important;
        border-radius: 6px !important;
      }
      .pkg-embarque-popup .pkg-extra-add-btn {
        width: 2rem;
        height: 2rem;
        border: 1px solid #0d6efd;
        border-radius: 6px;
        background: #fff;
        color: #0d6efd;
        font-weight: 700;
        line-height: 1;
      }
      .pkg-embarque-popup .pkg-extras-title {
        margin-top: 0.55rem;
        margin-bottom: 0.2rem;
        font-size: 0.8rem;
        font-weight: 700;
        color: #1f2937;
      }
      .pkg-embarque-popup .pkg-extras-wrap {
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        max-height: 170px;
        overflow: auto;
      }
      .pkg-embarque-popup .pkg-extras-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.78rem;
      }
      .pkg-embarque-popup .pkg-extras-table th,
      .pkg-embarque-popup .pkg-extras-table td {
        border-bottom: 1px solid #f1f5f9;
        padding: 0.25rem 0.35rem;
        text-align: left;
        vertical-align: top;
      }
      .pkg-embarque-popup .pkg-extras-table th {
        position: sticky;
        top: 0;
        background: #f8fafc;
        z-index: 1;
      }
      .pkg-action-row {
        display: flex;
        gap: 0.5rem;
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: 0.65rem;
      }
      .pkg-embarque-popup .pkg-extra-modal {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.35);
        z-index: 40;
        align-items: center;
        justify-content: center;
        padding: 0.5rem;
      }
      .pkg-embarque-popup .pkg-extra-modal-card {
        width: min(320px, 92vw);
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        padding: 0.5rem;
      }
      .pkg-embarque-popup .pkg-extra-modal-title {
        font-size: 0.85rem;
        font-weight: 700;
        margin-bottom: 0.3rem;
      }
      .pkg-embarque-popup .pkg-extra-modal label {
        display: block;
        font-size: 0.75rem;
        font-weight: 600;
        margin: 0.35rem 0 0.15rem;
      }
      .pkg-embarque-popup .pkg-extra-modal input,
      .pkg-embarque-popup .pkg-extra-modal select {
        width: 100%;
        font-size: 0.82rem;
        min-height: 2rem;
        padding: 0.2rem 0.35rem;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
      }
      .pkg-embarque-popup .pkg-extra-modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.35rem;
        margin-top: 0.45rem;
      }
      .pkg-embarque-popup .pkg-extra-modal-actions button {
        font-size: 0.78rem;
        padding: 0.22rem 0.6rem;
      }
      .pkg-embarque-popup .pkg-extra-modal-error {
        margin-top: 0.3rem;
        font-size: 0.75rem;
        color: #b91c1c;
        min-height: 1em;
      }
      .pkg-wrap .dt-paging ul.pagination,
      .pkg-wrap .dataTables_paginate ul.pagination {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: wrap !important;
        justify-content: flex-end;
        align-items: center !important;
        gap: 6px !important;
        list-style: none !important;
        padding-left: 0 !important;
        margin: .75rem 0 0 !important;
      }
      .pkg-wrap .dt-paging ul.pagination > li,
      .pkg-wrap .dataTables_paginate ul.pagination > li {
        display: inline-flex !important;
        list-style: none !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .pkg-wrap .dt-paging li::marker,
      .pkg-wrap .dataTables_paginate li::marker {
        content: "" !important;
      }
      .pkg-wrap .dt-paging .page-link,
      .pkg-wrap .dataTables_paginate .page-link {
        min-width: 30px;
        padding: 3px 9px !important;
        font-size: 12px !important;
        line-height: 1.25 !important;
        border-radius: 4px !important;
      }
    </style>

    <div class="pkg-wrap">
      <div class="card pkg-card mb-3">
        <div class="card-body">
          <div class="row g-3">
            <div class="col-12 col-md-3">
              <label class="form-label pkg-title">Fecha desde</label>
              <input id="f_fecha_desde" name="f_fecha_desde" type="date" class="form-control" value="${escapeHtml(state.fechaDesde || '')}">
            </div>
            <div class="col-12 col-md-3">
              <label class="form-label pkg-title">Fecha hasta</label>
              <input id="f_fecha_hasta" name="f_fecha_hasta" type="date" class="form-control" value="${escapeHtml(state.fechaHasta || '')}">
            </div>
            <div class="col-12 col-md-4">
              <label class="form-label pkg-title">Cliente</label>
              <select id="f_cliente" name="f_cliente" class="form-select">
                <option value="">-- Todos --</option>
                ${optionsHtml}
              </select>
            </div>
            <div class="col-12 col-md-2 d-flex align-items-end">
              <button type="button" id="btnBuscarOV" class="btn btn-primary w-100">Buscar Transacciones</button>
            </div>
            <div class="col-12 col-md-2 d-flex align-items-end">
              <button type="button" id="btnLimpiarFiltros" class="btn btn-outline-secondary w-100">Limpiar filtros</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card pkg-card mb-3">
        <div class="card-header bg-white">
          <strong>Envios Disponibles</strong>
        </div>
        <div class="card-body">
          <div class="pkg-action-row">
            <button type="button" id="btnGenerarEmbarque" class="btn btn-success btn-sm">Generar Embarque</button>
            <button type="button" id="btnLimpiarSeleccion" class="btn btn-outline-secondary btn-sm">Limpiar selección</button>
            <span id="lblResultCount" class="text-muted small"></span>
          </div>
          <div class="pkg-table-wrap">
            <table id="tbl_ov_results" class="table table-sm table-hover pkg-table mb-0 w-100">
              <thead>
                <tr>
                  <th style="width:40px;">
                    <input type="checkbox" id="chk_all_rows" />
                  </th>
                  <th>Fecha</th>
                  <th>Envio</th>
                  <th>Cliente</th>
                  <th>Pedido</th>
                  <th>Num Pallets</th>
                  <th>Num Cajas</th>
                  <th>Num Piezas</th>
                  <th>Tipo</th>
                  <th>Poblacion</th>
                  <th>Envio</th>
                  <th>Peso</th>
                  <th>Monto</th>
                </tr>
              </thead>
              <tbody>
                ${tableBodyHtml}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
    <script src="https://cdn.datatables.net/2.0.8/js/dataTables.min.js"></script>
    <script src="https://cdn.datatables.net/2.0.8/js/dataTables.bootstrap5.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/js/select2.min.js"></script>
    <script>
      (function() {
        var dtApi = null;
        var selectedOvMap = {};
        var modalClienteOptions = ${JSON.stringify(optionsHtml)};
        var suiteletUrl = (function() {
          try {
            var u = new URL(window.location.href);
            var script = u.searchParams.get('script');
            var deploy = u.searchParams.get('deploy');
            if (script && deploy) {
              return u.origin + '/app/site/hosting/scriptlet.nl?script=' + encodeURIComponent(script) + '&deploy=' + encodeURIComponent(deploy);
            }
            return u.href.split('#')[0];
          } catch (e) {
            return window.location.href;
          }
        })();

        function getRowChecks() {
          return document.querySelectorAll('.ov-row-check');
        }

        function syncAllCheckboxByMap() {
          var checks = getRowChecks();
          for (var i = 0; i < checks.length; i++) {
            var id = checks[i].value || '';
            checks[i].checked = !!selectedOvMap[id];
          }
          refreshSelectAllState();
        }

        function refreshSelectAllState() {
          var chkAll = document.getElementById('chk_all_rows');
          if (!chkAll) return;
          var checks = getRowChecks();
          if (!checks.length) {
            chkAll.checked = false;
            return;
          }
          var allChecked = true;
          for (var i = 0; i < checks.length; i++) {
            if (!checks[i].checked) {
              allChecked = false;
              break;
            }
          }
          chkAll.checked = allChecked;
        }

        function countCheckedRows() {
          var n = 0;
          for (var k in selectedOvMap) {
            if (Object.prototype.hasOwnProperty.call(selectedOvMap, k) && selectedOvMap[k]) n++;
          }
          return n;
        }

        function collectSelectedOvIds() {
          var ids = [];
          for (var k in selectedOvMap) {
            if (Object.prototype.hasOwnProperty.call(selectedOvMap, k) && selectedOvMap[k]) ids.push(k);
          }
          return ids;
        }

        function clearSelection() {
          selectedOvMap = {};
          syncAllCheckboxByMap();
        }

        function updateResultCount(n) {
          var lbl = document.getElementById('lblResultCount');
          if (!lbl) return;
          lbl.textContent = 'Resultados: ' + String(n || 0);
        }

        function escapeHtmlClient(s) {
          return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        }

        function rowHtml(r) {
          return '<tr>' +
            '<td><input class="ov-row-check" type="checkbox" value="' + escapeHtmlClient(r.ovId || '') + '"></td>' +
            '<td>' + escapeHtmlClient(r.fecha || '') + '</td>' +
            '<td>' + escapeHtmlClient(r.fulfillment || '') + '</td>' +
            '<td>' + escapeHtmlClient(r.cliente || '') + '</td>' +
            '<td>' + escapeHtmlClient(r.soNum || '') + '</td>' +
            '<td class="text-end">' + escapeHtmlClient(r.pallets || '') + '</td>' +
            '<td class="text-end">' + escapeHtmlClient(r.numCajas || '') + '</td>' +
            '<td class="text-end">' + escapeHtmlClient(r.numPzas || '') + '</td>' +
            '<td>' + escapeHtmlClient(r.tipo || '') + '</td>' +
            '<td>' + escapeHtmlClient(r.poblacion || '') + '</td>' +
            '<td>' + escapeHtmlClient(r.envio || '') + '</td>' +
            '<td class="text-end">' + escapeHtmlClient(r.peso || '') + '</td>' +
            '<td class="text-end">' + escapeHtmlClient(r.total || '') + '</td>' +
          '</tr>';
        }

        function buildUrl(paramsObj) {
          var u = new URL(suiteletUrl, window.location.origin);
          Object.keys(paramsObj || {}).forEach(function(k) {
            var val = paramsObj[k];
            if (val == null) return;
            u.searchParams.set(k, String(val));
          });
          return u.toString();
        }

        async function fetchJson(paramsObj) {
          var resp = await fetch(buildUrl(paramsObj), { method: 'GET', cache: 'no-store' });
          var ct = (resp.headers.get('Content-Type') || '').toLowerCase();
          if (ct.indexOf('application/json') === -1) {
            var text = await resp.text();
            throw new Error('Respuesta no JSON: ' + (text || '').slice(0, 200));
          }
          return await resp.json();
        }

        function destroyDataTable() {
          if (!dtApi) return;
          try { dtApi.destroy(); } catch (e) {}
          dtApi = null;
        }

        function formatCurrency(val) {
          var n = Number(val);
          if (!isFinite(n)) return '';
          return '$ ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function initSelect2() {
          if (typeof $ === 'undefined' || !$.fn || !$.fn.select2) return;
          var $cliente = $('#f_cliente');
          if (!$cliente.length) return;
          $cliente.select2({
            theme: 'bootstrap-5',
            width: '100%',
            placeholder: '-- Todos --',
            allowClear: true
          });
        }

        function initDataTable() {
          if (typeof DataTable === 'undefined') return;
          var tbl = document.getElementById('tbl_ov_results');
          if (!tbl) return;
          dtApi = new DataTable(tbl, {
            responsive: false,
            scrollX: true,
            pageLength: 5000,
            lengthMenu: [1000, 2000, 5000],
            order: [[1, 'desc']],
            language: {
              search: 'Buscar:',
              lengthMenu: 'Mostrar _MENU_ registros',
              info: 'Mostrando _START_ a _END_ de _TOTAL_ registros',
              infoEmpty: 'Mostrando 0 a 0 de 0 registros',
              zeroRecords: 'No se encontraron resultados',
              emptyTable: 'Sin resultados',
              paginate: { first: 'Primero', previous: 'Anterior', next: 'Siguiente', last: 'Ultimo' }
            },
            columnDefs: [
              { targets: 0, orderable: false, searchable: false },
              {
                targets: 12,
                render: function(data, type) {
                  if (type === 'display') return formatCurrency(data);
                  var n = Number(data);
                  return isFinite(n) ? n : 0;
                },
                className: 'text-end'
              }
            ]
          });

          dtApi.on('draw', function() {
            syncAllCheckboxByMap();
          });
        }

        function renderRows(rows) {
          var tbody = document.querySelector('#tbl_ov_results tbody');
          if (!tbody) return;
          destroyDataTable();
          var safeRows = Array.isArray(rows) ? rows : [];
          tbody.innerHTML = safeRows.map(rowHtml).join('');
          initDataTable();
          syncAllCheckboxByMap();
          updateResultCount(safeRows.length);
        }

        function getFilterValues() {
          var fechaDesde = document.getElementById('f_fecha_desde');
          var fechaHasta = document.getElementById('f_fecha_hasta');
          var cliente = document.getElementById('f_cliente');
          return {
            f_fecha_desde: fechaDesde ? (fechaDesde.value || '') : '',
            f_fecha_hasta: fechaHasta ? (fechaHasta.value || '') : '',
            f_cliente: cliente ? (cliente.value || '') : ''
          };
        }

        function clearFilters() {
          var fechaDesde = document.getElementById('f_fecha_desde');
          var fechaHasta = document.getElementById('f_fecha_hasta');
          var cliente = document.getElementById('f_cliente');
          if (fechaDesde) fechaDesde.value = '';
          if (fechaHasta) fechaHasta.value = '';
          if (cliente) {
            cliente.value = '';
            if (typeof $ !== 'undefined' && $.fn && $.fn.select2) {
              $(cliente).val('').trigger('change');
            }
          }
        }

        async function doSearch() {
          Swal.fire({
            title: 'Buscando transacciones...',
            allowOutsideClick: false,
            didOpen: function() { Swal.showLoading(); }
          });
          try {
            clearSelection();
            var filters = getFilterValues();
            var json = await fetchJson({
              action: 'search',
              f_fecha_desde: filters.f_fecha_desde,
              f_fecha_hasta: filters.f_fecha_hasta,
              f_cliente: filters.f_cliente
            });
            if (!json || !json.ok) throw new Error((json && json.message) ? json.message : 'Error al buscar.');
            renderRows(json.rows || []);
            Swal.close();
          } catch (err) {
            Swal.close();
            Swal.fire({ icon: 'error', title: 'Error', text: (err && err.message) ? err.message : String(err) });
          }
        }

        async function doCreatePackage(payload) {
          Swal.fire({
            title: 'Creando embarque...',
            allowOutsideClick: false,
            didOpen: function() { Swal.showLoading(); }
          });
          try {
            var json = await fetchJson({
              action: 'create',
              selected_ovs: payload.selectedOvs,
              transportista: payload.transportista,
              placa: payload.placa,
              tipo_unidad: payload.tipoUnidad,
              chofer: payload.chofer,
              salida: payload.salida,
              extras_json: JSON.stringify(payload.extras || [])
            });
            if (!json || !json.ok) throw new Error((json && json.message) ? json.message : 'No se pudo crear el embarque.');
            Swal.fire({ icon: 'success', title: 'Proceso completado', text: json.message || 'Embarque creado.' });
            clearSelection();
            await doSearch();
          } catch (err) {
            Swal.close();
            Swal.fire({ icon: 'error', title: 'Error', text: (err && err.message) ? err.message : String(err) });
          }
        }

        function doPrintPackage(payload) {
          var pdfUrl = buildUrl({
            action: 'print',
            selected_ovs: payload.selectedOvs,
            transportista: payload.transportista,
            placa: payload.placa,
            tipo_unidad: payload.tipoUnidad,
            chofer: payload.chofer,
            salida: payload.salida,
            extras_json: JSON.stringify(payload.extras || [])
          });
          var popup = window.open('about:blank', '_blank');
          if (popup) {
            popup.location.href = pdfUrl;
            return;
          }
          window.location.href = pdfUrl;
        }

        function bindActions() {
          var btnBuscar = document.getElementById('btnBuscarOV');
          if (btnBuscar) {
            btnBuscar.addEventListener('click', doSearch);
          }

          var btnLimpiarFiltros = document.getElementById('btnLimpiarFiltros');
          if (btnLimpiarFiltros) {
            btnLimpiarFiltros.addEventListener('click', async function() {
              clearFilters();
              await doSearch();
            });
          }

          var chkAll = document.getElementById('chk_all_rows');
          if (chkAll) {
            chkAll.addEventListener('change', function() {
              var checks = getRowChecks();
              for (var i = 0; i < checks.length; i++) {
                checks[i].checked = chkAll.checked;
                if (checks[i].value) selectedOvMap[checks[i].value] = chkAll.checked;
              }
            });
          }

          var tbl = document.getElementById('tbl_ov_results');
          if (tbl) {
            tbl.addEventListener('change', function(ev) {
              var target = ev.target;
              if (!target || !target.classList || !target.classList.contains('ov-row-check')) return;
              if (target.value) selectedOvMap[target.value] = !!target.checked;
              refreshSelectAllState();
            });
          }

          var btnLimpiar = document.getElementById('btnLimpiarSeleccion');
          if (btnLimpiar) {
            btnLimpiar.addEventListener('click', function() {
              clearSelection();
              Swal.fire({
                icon: 'info',
                title: 'Selección limpiada',
                text: 'Se quitaron todos los envios seleccionados.'
              });
            });
          }

          var btnGenerar = document.getElementById('btnGenerarEmbarque');
          if (btnGenerar) {
            btnGenerar.addEventListener('click', async function() {
              var selected = countCheckedRows();
              if (!selected) {
                Swal.fire({
                  icon: 'warning',
                  title: 'Sin selección',
                  text: 'Selecciona al menos un envio en la tabla.'
                });
                return;
              }

              var extras = [];

              function renderExtrasRows() {
                var body = document.getElementById('sw_extras_body');
                if (!body) return;
                if (!extras.length) {
                  body.innerHTML = '<tr><td colspan="4" class="text-muted">Sin cajas extras</td></tr>';
                  return;
                }
                body.innerHTML = extras.map(function(e) {
                  return '<tr>' +
                    '<td>' + escapeHtmlClient(e.numero) + '</td>' +
                    '<td>' + escapeHtmlClient(e.clienteName) + '</td>' +
                    '<td>' + escapeHtmlClient(e.observaciones || '') + '</td>' +
                    '<td class="text-center"><button type="button" class="btn btn-outline-danger btn-sm sw-extra-del" data-extra-id="' + escapeHtmlClient(e.extraId) + '" title="Eliminar" aria-label="Eliminar">&#128465;</button></td>' +
                  '</tr>';
                }).join('');
              }

              function clearExtraModalFields() {
                var numero = document.getElementById('sw_extra_numero');
                var cliente = document.getElementById('sw_extra_cliente');
                var obs = document.getElementById('sw_extra_obs');
                var err = document.getElementById('sw_extra_error');
                if (numero) numero.value = '';
                if (cliente) cliente.value = '';
                if (obs) obs.value = '';
                if (err) err.textContent = '';
              }

              function toggleExtraModal(show) {
                var panel = document.getElementById('sw_extra_modal');
                if (!panel) return;
                panel.style.display = show ? 'flex' : 'none';
                if (show) {
                  clearExtraModalFields();
                  var numero = document.getElementById('sw_extra_numero');
                  if (numero) numero.focus();
                }
              }

              function getExtraFormData() {
                var numeroEl = document.getElementById('sw_extra_numero');
                var clienteSel = document.getElementById('sw_extra_cliente');
                var obsEl = document.getElementById('sw_extra_obs');
                var err = document.getElementById('sw_extra_error');
                if (err) err.textContent = '';

                var numeroRaw = numeroEl ? String(numeroEl.value || '').trim() : '';
                var numero = Number(numeroRaw);
                if (!Number.isFinite(numero) || numero <= 0) {
                  if (err) err.textContent = 'Ingresa un numero valido mayor a 0.';
                  return null;
                }
                var clienteId = clienteSel ? String(clienteSel.value || '').trim() : '';
                if (!clienteId) {
                  if (err) err.textContent = 'Selecciona un cliente.';
                  return null;
                }
                var clienteName = '';
                if (clienteSel && clienteSel.options && clienteSel.selectedIndex >= 0) {
                  clienteName = (clienteSel.options[clienteSel.selectedIndex].text || '').trim();
                }
                var observaciones = obsEl ? String(obsEl.value || '').trim() : '';
                return {
                  numero: numero,
                  clienteId: clienteId,
                  clienteName: clienteName,
                  extraId: String(Date.now()) + '_' + String(Math.random()).slice(2, 8),
                  observaciones: observaciones
                };
              }

              await Swal.fire({
                title: 'Generar Embarque',
                html: '' +
                  '<div class="pkg-embarque-fields" style="text-align:left">' +
                    '<label for="sw_transportista">Transportista</label>' +
                    '<input id="sw_transportista" class="swal2-input" placeholder="Nombre del transportista">' +
                    '<label for="sw_placa">Placa</label>' +
                    '<input id="sw_placa" class="swal2-input" placeholder="Placa de la unidad">' +
                    '<label for="sw_tipo_unidad">Tipo de Unidad</label>' +
                    '<input id="sw_tipo_unidad" class="swal2-input" placeholder="Tipo de unidad">' +
                    '<label for="sw_chofer">Chofer</label>' +
                    '<input id="sw_chofer" class="swal2-input" placeholder="Nombre del chofer">' +
                    '<label for="sw_salida">Hora de salida</label>' +
                    '<input id="sw_salida" type="datetime-local" class="swal2-input">' +
                    '<div style="display:flex;justify-content:flex-end;margin-top:6px;">' +
                      '<button type="button" id="sw_add_extra_btn" class="pkg-extra-add-btn" title="Añadir Extras">+</button>' +
                    '</div>' +
                    '<div id="sw_extra_modal" class="pkg-extra-modal">' +
                      '<div class="pkg-extra-modal-card">' +
                        '<div class="pkg-extra-modal-title">Añadir Extras</div>' +
                        '<label for="sw_extra_numero">Numero</label>' +
                        '<input id="sw_extra_numero" type="number" min="1" step="1" inputmode="numeric" placeholder="Cantidad">' +
                        '<label for="sw_extra_cliente">Cliente</label>' +
                        '<select id="sw_extra_cliente"><option value="">-- Selecciona --</option>' + modalClienteOptions + '</select>' +
                        '<label for="sw_extra_obs">Observaciones</label>' +
                        '<input id="sw_extra_obs" placeholder="Notas u observaciones">' +
                        '<div id="sw_extra_error" class="pkg-extra-modal-error"></div>' +
                        '<div class="pkg-extra-modal-actions">' +
                          '<button type="button" id="sw_extra_cancel" class="btn btn-outline-secondary btn-sm">Cancelar</button>' +
                          '<button type="button" id="sw_extra_add" class="btn btn-primary btn-sm">Añadir</button>' +
                        '</div>' +
                      '</div>' +
                    '</div>' +
                    '<div class="pkg-extras-title">Cajas Extras</div>' +
                    '<div class="pkg-extras-wrap">' +
                      '<table class="pkg-extras-table">' +
                        '<thead><tr><th>Cantidad</th><th>Cliente</th><th>Notas</th><th>Accion</th></tr></thead>' +
                        '<tbody id="sw_extras_body"><tr><td colspan="4" class="text-muted">Sin cajas extras</td></tr></tbody>' +
                      '</table>' +
                    '</div>' +
                  '</div>',
                width: 'min(560px, 96vw)',
                padding: '0.55rem',
                focusConfirm: false,
                showCancelButton: true,
                customClass: { popup: 'pkg-embarque-popup' },
                confirmButtonText: 'Crear Embarque',
                cancelButtonText: 'Cancelar',
                didOpen: function() {
                  renderExtrasRows();
                  var addBtn = document.getElementById('sw_add_extra_btn');
                  var cancelExtraBtn = document.getElementById('sw_extra_cancel');
                  var addExtraBtn = document.getElementById('sw_extra_add');

                  if (addBtn) {
                    addBtn.addEventListener('click', function() {
                      toggleExtraModal(true);
                    });
                  }

                  if (cancelExtraBtn) {
                    cancelExtraBtn.addEventListener('click', function() {
                      toggleExtraModal(false);
                    });
                  }

                  if (addExtraBtn) {
                    addExtraBtn.addEventListener('click', function() {
                      var extra = getExtraFormData();
                      if (!extra) return;
                    extras.push(extra);
                      toggleExtraModal(false);
                    renderExtrasRows();
                    });
                  }

                  var extrasBody = document.getElementById('sw_extras_body');
                  if (extrasBody) {
                    extrasBody.addEventListener('click', function(ev) {
                      var target = ev.target;
                      if (!target || !target.classList || !target.classList.contains('sw-extra-del')) return;
                      var extraId = String(target.getAttribute('data-extra-id') || '');
                      if (!extraId) return;
                      extras = extras.filter(function(item) {
                        return String(item.extraId || '') !== extraId;
                      });
                      renderExtrasRows();
                    });
                  }
                },
                preConfirm: function() {
                  var transportista = (document.getElementById('sw_transportista').value || '').trim();
                  var placa = (document.getElementById('sw_placa').value || '').trim();
                  var tipoUnidad = (document.getElementById('sw_tipo_unidad').value || '').trim();
                  var chofer = (document.getElementById('sw_chofer').value || '').trim();
                  var salida = document.getElementById('sw_salida').value;
                  if (!transportista || !transportista.trim()) {
                    Swal.showValidationMessage('El nombre de transportista es obligatorio.');
                    return false;
                  }
                  if (!placa) {
                    Swal.showValidationMessage('La placa es obligatoria.');
                    return false;
                  }
                  if (!tipoUnidad) {
                    Swal.showValidationMessage('El tipo de unidad es obligatorio.');
                    return false;
                  }
                  if (!chofer) {
                    Swal.showValidationMessage('El chofer es obligatorio.');
                    return false;
                  }
                  if (!salida) {
                    Swal.showValidationMessage('La hora de salida es obligatoria.');
                    return false;
                  }
                  doPrintPackage({
                    selectedOvs: collectSelectedOvIds().join(','),
                    transportista: transportista,
                    placa: placa,
                    tipoUnidad: tipoUnidad,
                    chofer: chofer,
                    salida: salida,
                    extras: extras.slice()
                  });
                  // Mantener el modal abierto para no volver a capturar datos.
                  return false;
                }
              });
            });
          }
        }

        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', function() {
            selectedOvMap = {};
            initSelect2();
            initDataTable();
            syncAllCheckboxByMap();
            bindActions();
          });
        } else {
          selectedOvMap = {};
          initSelect2();
          initDataTable();
          syncAllCheckboxByMap();
          bindActions();
        }
      })();
    </script>
    `;
  }

  function buildCustomerOptionsHtml(options, selectedId) {
    const list = Array.isArray(options) ? options : [];
    const selected = String(selectedId || '');
    let html = '';
    for (let i = 0; i < list.length; i++) {
      const opt = list[i];
      if (!opt || !opt.id) continue;
      const value = String(opt.id);
      const isSelected = (value === selected) ? ' selected' : '';
      html += '<option value="' + escapeHtml(value) + '"' + isSelected + '>' + escapeHtml(opt.name || value) + '</option>';
    }
    return html;
  }

  function buildRowsHtml(rows) {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      return '';
    }
    let html = '';
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      html += '<tr>' +
        '<td><input class="ov-row-check" type="checkbox" value="' + escapeHtml(r.ovId || '') + '"></td>' +
        '<td>' + escapeHtml(r.fecha || '') + '</td>' +
        '<td>' + escapeHtml(r.fulfillment || '') + '</td>' +
        '<td>' + escapeHtml(r.cliente || '') + '</td>' +
        '<td>' + escapeHtml(r.soNum || '') + '</td>' +
        '<td class="text-end">' + escapeHtml(r.pallets || '') + '</td>' +
        '<td class="text-end">' + escapeHtml(r.numCajas || '') + '</td>' +
        '<td class="text-end">' + escapeHtml(r.numPzas || '') + '</td>' +
        '<td>' + escapeHtml(r.tipo || '') + '</td>' +
        '<td>' + escapeHtml(r.poblacion || '') + '</td>' +
        '<td>' + escapeHtml(r.envio || '') + '</td>' +
        '<td class="text-end">' + escapeHtml(r.peso || '') + '</td>' +
        '<td class="text-end">' + escapeHtml(r.total || '') + '</td>' +
      '</tr>';
    }
    return html;
  }

  function parseSelectedOvIds(rawValue) {
    const raw = String(rawValue || '');
    if (!raw) return [];
    const map = {};
    const list = [];
    raw.split(',').forEach((part) => {
      const id = String(part || '').trim();
      if (!/^\d+$/.test(id)) return;
      if (map[id]) return;
      map[id] = true;
      list.push(id);
    });
    return list;
  }

  function parseExtras(rawValue) {
    const raw = String(rawValue || '').trim();
    if (!raw) return [];
    let parsed = [];
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      log.error({ title: 'parseExtras', details: e });
      return [];
    }
    if (!Array.isArray(parsed)) return [];
    const out = [];
    for (let i = 0; i < parsed.length; i++) {
      const extra = parsed[i] || {};
      const numero = Number(extra.numero);
      const clienteId = String(extra.clienteId || '').trim();
      if (!Number.isFinite(numero) || numero <= 0) continue;
      if (!/^\d+$/.test(clienteId)) continue;
      out.push({
        numero: numero,
        clienteId: clienteId,
        observaciones: String(extra.observaciones || '').trim()
      });
    }
    return out;
  }

  function buildPrintDataFromState(state) {
    const selectedIds = parseSelectedOvIds(state.selectedOvs || '');
    const extras = parseExtras(state.extrasJson || '');
    const detailRows = loadPrintRowsBySelection(selectedIds);
    const salidaRaw = String(state.salida || '').trim();
    const salidaDate = salidaRaw ? new Date(salidaRaw) : null;

    let salida_fecha = '';
    let salida_hora = '';
    if (salidaDate && !Number.isNaN(salidaDate.getTime())) {
      const dd = String(salidaDate.getDate()).padStart(2, '0');
      const mm = String(salidaDate.getMonth() + 1).padStart(2, '0');
      const yyyy = String(salidaDate.getFullYear());
      salida_fecha = dd + '-' + mm + '-' + yyyy;

      const h24 = salidaDate.getHours();
      const hh12 = String((h24 % 12) || 12).padStart(2, '0');
      const min = String(salidaDate.getMinutes()).padStart(2, '0');
      const sec = String(salidaDate.getSeconds()).padStart(2, '0');
      const ampm = h24 >= 12 ? 'pm' : 'am';
      salida_hora = hh12 + ':' + min + ':' + sec + ' ' + ampm;
    }

    return {
      nombreTransportista: state.transportista || '',
      placa: state.placa || '',
      tipoUnidad: state.tipoUnidad || '',
      salida_fecha: salida_fecha,
      salida_hora: salida_hora,
      // Compatibilidad temporal con campos usados en otros bloques del formato.
      codigo: selectedIds.length ? selectedIds[0] : '',
      descripcion: 'PREVIEW EMBARQUE',
      cantidadTarima: String(selectedIds.length),
      chofer: state.chofer || '',
      embarque: selectedIds.length ? selectedIds[0] : '',
      proveedor: state.transportista || '',
      fecha: salida_fecha,
      extrasCount: String(extras.length),
      detailRows: detailRows
    };
  }

  function loadPrintRowsBySelection(selectedIds) {
    const ids = Array.isArray(selectedIds) ? selectedIds : [];
    if (!ids.length) return [];

    const numericIds = [];
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i] || '').trim();
      if (!/^\d+$/.test(id)) continue;
      numericIds.push(Number(id));
    }
    if (!numericIds.length) return [];

    const placeholders = numericIds.map(() => '?').join(', ');
    const sql = [
      'SELECT',
      '  Fulfillment.id AS ov_id,',
      "  TO_CHAR(Fulfillment.trandate, 'YYYY-MM-DD') AS fecha,",
      '  Fulfillment.tranid AS fulfillment,',
      '  BUILTIN.DF(so.entity) AS cliente,',
      '  so.tranid AS so_num,',
      '  0 AS pallets,',
      '  NVL(SP.num_cajas, 0) AS num_cajas,',
      '  NVL(SP.peso, 0) AS peso,',
      '  SUM(ABS(IFL.quantity)) AS num_pzas,',
      '  BUILTIN.DF(so.custbodycustomlist_zrmt_tipo_de_orden) AS tipo,',
      "  'Domicilio' AS envio,",
      '  NVL(b.city, BUILTIN.DF(b.country)) AS direcc,',
      '  SUM(ABS(IFL.quantity) * NVL(SOL.rate, 0)) AS total',
      'FROM itemFulfillment Fulfillment',
      'LEFT JOIN (',
      '  SELECT',
      '    itemfulfillment,',
      '    COUNT(*) AS num_cajas,',
      '    SUM(weightinlbs) AS peso',
      '  FROM ShipmentPackage',
      '  GROUP BY itemfulfillment',
      ') SP ON SP.itemfulfillment = Fulfillment.id',
      'LEFT JOIN TransactionLine IFL ON IFL.transaction = Fulfillment.id AND IFL.quantity > 0',
      'LEFT JOIN transaction so ON Fulfillment.createdFrom = so.id',
      "LEFT JOIN TransactionLine SOL ON SOL.transaction = so.id AND SOL.item = IFL.item AND SOL.taxline = 'F' AND SOL.iscogs = 'F' AND SOL.transactiondiscount = 'F' AND SOL.linesequencenumber > 0",
      'LEFT JOIN customer c ON so.entity = c.id',
      'LEFT JOIN EntityAddress b ON c.DefaultShippingAddress = b.nKey',
      'WHERE Fulfillment.id IN (' + placeholders + ')',
      'GROUP BY',
      '  Fulfillment.id,',
      '  Fulfillment.trandate,',
      '  Fulfillment.tranid,',
      '  BUILTIN.DF(so.entity),',
      '  so.tranid,',
      '  BUILTIN.DF(so.custbodycustomlist_zrmt_tipo_de_orden),',
      '  NVL(b.city, BUILTIN.DF(b.country)),',
      '  SP.num_cajas,',
      '  SP.peso',
      'ORDER BY Fulfillment.tranid'
    ].join('\n');

    const rows = [];
    try {
      const paged = query.runSuiteQLPaged({
        query: sql,
        params: numericIds,
        pageSize: 500
      });
      const ranges = paged.pageRanges || [];
      for (let i = 0; i < ranges.length; i++) {
        const page = paged.fetch({ index: ranges[i].index });
        const pageData = extractSuiteQLPageData(page);
        for (let j = 0; j < pageData.length; j++) {
          const row = pageData[j];
          rows.push({
            ovId: valueOrEmpty(getSuiteQLRowValue(row, 0)),
            fecha: valueOrEmpty(getSuiteQLRowValue(row, 1)),
            fulfillment: valueOrEmpty(getSuiteQLRowValue(row, 2)),
            cliente: valueOrEmpty(getSuiteQLRowValue(row, 3)),
            soNum: valueOrEmpty(getSuiteQLRowValue(row, 4)),
            pallets: valueOrEmpty(getSuiteQLRowValue(row, 5)),
            numCajas: valueOrEmpty(getSuiteQLRowValue(row, 6)),
            peso: formatAmount(getSuiteQLRowValue(row, 7)),
            numPzas: valueOrEmpty(getSuiteQLRowValue(row, 8)),
            tipo: valueOrEmpty(getSuiteQLRowValue(row, 9)),
            envio: valueOrEmpty(getSuiteQLRowValue(row, 10)),
            poblacion: valueOrEmpty(getSuiteQLRowValue(row, 11)),
            total: formatAmount(getSuiteQLRowValue(row, 12))
          });
        }
      }
    } catch (e) {
      log.error({ title: 'loadPrintRowsBySelection', details: e });
      return [];
    }

    return rows;
  }

  function buildPrintDetailRowsXml(rows) {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      return '<tr><td colspan="11" style="page-break-inside: avoid; text-align:center; font-size:8pt; padding:6pt;">Sin envios seleccionados</td></tr>';
    }
    let html = '';
    for (let i = 0; i < list.length; i++) {
      const r = list[i] || {};
      html +=
        '<tr style="border: 1pt solid #000; margin: 0; padding: 0; white-space: nowrap; height: 8mm; vertical-align: middle;" >' +
        '<td width="7%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000; border-left: 1pt solid #000;">' + xmlEscape(r.fulfillment || '') + '</td>' +
        '<td width="18%" align="left"   style="page-break-inside: avoid; font-size:6pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.cliente || '') + '</td>' +
        '<td width="8%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.soNum || '') + '</td>' +
        '<td width="8%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.pallets || '') + '</td>' +
        '<td width="8%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.numCajas || '') + '</td>' +
        '<td width="8%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.numPzas || '') + '</td>' +
        '<td width="9%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.tipo || '') + '</td>' +
        '<td width="12%" align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.poblacion || '') + '</td>' +
        '<td width="7%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.envio || '') + '</td>' +
        '<td width="7%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.peso || '') + '</td>' +
        '<td width="8%"  align="center" style="page-break-inside: avoid; font-size:8pt; text-align:center; vertical-align: middle; border-right: 1pt solid #000;">' + xmlEscape(r.total || '') + '</td>' +
        '</tr>';
    }
    return html;
  }

  function xmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeDate(value) {
    if (!value || typeof value !== 'string') return '';
    const v = value.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  }

  function parseDateTimeLocal(value) {
    if (!value || typeof value !== 'string') return null;
    const v = value.trim();
    if (!v) return null;
    const date = new Date(v);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function buildPackageName(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const h = String(dateObj.getHours()).padStart(2, '0');
    const mi = String(dateObj.getMinutes()).padStart(2, '0');
    return 'EMBARQUE ' + y + m + d + '-' + h + mi;
  }

  function valueOrEmpty(v) {
    return (v !== null && v !== undefined) ? String(v) : '';
  }

  function formatAmount(v) {
    const n = Number(v);
    if (!isFinite(n)) return '';
    return n.toFixed(2);
  }

  function formatodeImpresion(datos) 
  {
    try 
    {

      //https://11081497-sb1.app.netsuite.com/app/common/custom/advancedprint/pdftemplate.nl?id=146&nl=F&tt=Custom&pt=CUSTOMRECORD&source=F&savedsearchid=-1&rt=CUSTOMRECORD_QM_SPEC_CONFORMANCE&e=T&sc=-90


      let fondo_footer = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=66954&c=11081497_SB1&h=jauCqqLaFlxkdr1f9nzHMNXjrv9dgCS5j2Jexi7GWI9eQxVJ";
      fondo_footer = xmlEscape(fondo_footer);

      let fondo_header = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=66955&c=11081497_SB1&h=y-A02xgWO5UKCxtFezl2KVMLzmlrmm4tla4AN1jixpCo5BWK";
      fondo_header = xmlEscape(fondo_header);

      datos.cliente = "Juan Pérez";
      datos.total = 1800;
      datos.fondo_footer = fondo_footer;
      datos.fondo_header = fondo_header;
      datos.detailRowsHtml = '';
      datos.detailRowsHtml = buildPrintDetailRowsXml(datos.detailRows || []);

      var renderer = render.create();
      renderer.setTemplateById(146);
      renderer.addCustomDataSource({
        format: render.DataSource.OBJECT,
        alias: 'data',
        data: datos || {}
      });
      return renderer.renderAsPdf();
    } 
    catch(ex) 
    {
      log.error({ title: 'formatodeImpresion', details: ex });
      throw ex;
    }
  }

  function formatodeImpresion_bkp(datos) {
    try {

      let fondo_footer = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=66954&c=11081497_SB1&h=jauCqqLaFlxkdr1f9nzHMNXjrv9dgCS5j2Jexi7GWI9eQxVJ";
      fondo_footer = xmlEscape(fondo_footer);

      let fondo_header = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=66955&c=11081497_SB1&h=y-A02xgWO5UKCxtFezl2KVMLzmlrmm4tla4AN1jixpCo5BWK";
      fondo_header = xmlEscape(fondo_header);

      function safe(v) { return xmlEscape(((v ?? '') + '').trim()); }

      var nombreTransportista = safe(datos.nombreTransportista || '');
      var placa = safe(datos.placa || '');
      var tipoUnidad = safe(datos.tipoUnidad || '');
      var chofer = safe(datos.chofer || '');
      var salida_fecha = safe(datos.salida_fecha || '');
      var salida_hora = safe(datos.salida_hora || '');
      var extrasCount = safe(datos.extrasCount || '0');
      var detailRowsHtml = buildPrintDetailRowsXml(datos.detailRows || []);
      var nombre = runtime.getCurrentUser();
      var responsable = safe(nombre.name || '');
      var embarque = safe(datos.embarque || '16724');


      var now = new Date();
      var mesesEs = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
      ];
      var dd = String(now.getDate()).padStart(2, '0');
      var mesNombre = mesesEs[now.getMonth()] || '';
      var yyyy = String(now.getFullYear());
      var hh = String(now.getHours()).padStart(2, '0');
      var mm = String(now.getMinutes()).padStart(2, '0');
      var ss = String(now.getSeconds()).padStart(2, '0');
      var fechaImpresion = safe(dd + '-' + mesNombre + '-' + yyyy);
      var horaImpresion = safe(hh + ':' + mm + ':' + ss);

      return (
        '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
        '<pdf>' +
        '  <head>' +
        '    <macrolist>' +

        '      <macro id="pgHeader">' +
        '        <table width="100%" cellspacing="0" cellpadding="0" style="width:100%; height:70mm; min-height:70mm; table-layout:fixed; border-collapse:collapse; margin:0; background-image:url(' + fondo_header + '); background-size:100% 100%; background-repeat:no-repeat; font-size:10pt;">' +
        '          <tr><td>' +
        
        '            <table width="100%" cellspacing="0" cellpadding="0" style="width:100%; table-layout:fixed; border-collapse:collapse; margin:0;">' +
        '              <tr height="10mm" style="margin-top:5mm;">' +
        '                <td width="40%" align="right" style="font-size:11pt; vertical-align:top;"><span style="font-weight:bold;"></span></td>' +
        '                <td width="40%" align="right" style="font-size:11pt; vertical-align:top;"><span style="font-weight:bold;"></span></td>' +
        '                <td width="20%" align="center" style="font-size:11pt; vertical-align:top;">' + fechaImpresion + '<br/>' + horaImpresion + '</td>' +
        '              </tr>' +
        '              <tr height="10mm" style="margin-top:15mm;">' +
        '                <td width="35%" align="right" style="font-size:11pt; vertical-align:top;"><span style="font-weight:bold;"></span></td>' +
        '                <td width="30%" align="center" style="font-size:14pt; margin-left: -05mm; vertical-align:top;"><span style="font-weight:bold;">' + embarque + '</span></td>' +
        '                <td width="35%" align="right" style="font-size:11pt; vertical-align:top;"><span style="font-weight:bold;"></span></td>' +
        '              </tr>' +
        '              <tr height="5mm" style="margin-top:7mm;">' +
        '                <td width="30%" align="left" style="margin-left: 25mm; font-size:11pt; vertical-align:top;">' + nombreTransportista + '</td>' +
        '                <td width="30%" align="left" style="margin-left: 25mm; font-size:11pt; vertical-align:top;">' + responsable + '<span style="font-weight:bold;"></span></td>' +
        '                <td width="40%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '              </tr>' +
        '              <tr height="6mm" style="margin-top:1mm;">' +
        '                <td width="30%" align="left" style="margin-left: 25mm; font-size:11pt; vertical-align:top;">' + placa + '</td>' +
        '                <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '                <td width="40%" align="center" style="font-size:11pt; vertical-align:top;">' + salida_fecha + '</td>' +
        '              </tr>' +
        '              <tr height="6mm" style="margin-top:1mm;">' +
        '                <td width="30%" align="left" style="margin-left: 35mm; font-size:11pt; vertical-align:top;">' + tipoUnidad + '</td>' +
        '                <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '                <td width="40%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '              </tr>' +
        '              <tr height="5mm" style="margin-top:1mm;">' +
        '                <td width="30%" align="left" style="margin-left: 25mm; font-size:11pt; vertical-align:top;">' + chofer + '</td>' +
        '                <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '                <td width="40%" align="center" style="margin-top: -3mm; font-size:11pt; vertical-align:top;">' + salida_hora + '</td>' +
        '              </tr>' +

        '            </table>' +


        '          </td></tr>' +
        '        </table>' +
        '      </macro>' +


        '      <macro id="pgFooter">' +
        '        <table width="100%" cellspacing="0" cellpadding="0" style="width:100%; height:40mm; min-height:40mm; table-layout:fixed; border-collapse:collapse; margin:0; font-size:10pt;">' +
        '          <tr><td>' +
        
        '            <table width="100%" cellspacing="0" cellpadding="0" style="width:100%; table-layout:fixed; border-collapse:collapse; margin:0;">' +
        
        '            <tr height="5mm" style="margin-top:0mm;">' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:12pt; vertical-align:top;">Entrego:</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:12pt; vertical-align:top;">Recibio:</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:12pt; vertical-align:top;">Verifico:</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '            </tr>' +

        '            <tr height="5mm" style="margin-top:8mm;">' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; border-top: 1px solid #000; vertical-align:top;">Jefe de Embarques / Supervisor</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; border-top: 1px solid #000; vertical-align:top;">Transportista</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; border-top: 1px solid #000; vertical-align:top;">Vigilancia</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '            </tr>' +

        '            <tr height="5mm" style="margin-top:6mm;">' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="right" style="font-size:9pt; vertical-align:top;">FT01-PGOPE-03</td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '            </tr>' +

        '            <tr height="5mm" style="margin-top:2mm;">' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="center" style="font-size:11pt; vertical-align:top;"></td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '              <td width="30%" align="right" style="font-size:9pt; vertical-align:top;">Pag. <pagenumber/> de <totalpages/></td>' +
        '              <td width="2%" align="center" style="font-size:12pt; vertical-align:top;"></td>' +
        '            </tr>' +

        '            </table>' +
        '          </td></tr>' +
        '        </table>' +
        '      </macro>' +


        '    </macrolist>' +


        '    <style type="text/css">' +
        '      @page { size: Letter landscape; margin: 0mm 0mm 0mm 0mm; }' +
        '      body { font-family: Helvetica, Arial, sans-serif; font-size: 9pt; color: #111; padding: 0; margin: 0; }' +
        '      table { border-collapse: collapse; width: 100%; }' +
        '      .sec { margin-top: 6pt; }' +
        '      .sec-title { font-size: 10pt; font-weight: bold; padding: 4pt 6pt; background: #f1f5f9; border: 1pt solid #cbd5e1; }' +
        '      .grid td { border: 1pt solid #cbd5e1; padding: 4pt 6pt; }' +
        '      .lbl { font-weight: bold; background: #f8fafc; width: 22%; }' +
        '      .val { width: 28%; }' +
        '      .detail { table-layout: fixed; margin-top: 3pt; }' +
        '      .detail th { border: 1pt solid #9ca3af; background: #eef2f7; padding: 3pt 4pt; text-align: left; font-weight: bold; font-size: 8pt; }' +
        '      .detail td { border: 1pt solid #d1d5db; padding: 3pt 4pt; font-size: 8pt; }' +
        '      .right { text-align: right; }' +
        '    </style>' +
        '  </head>' +
        '  <body margin="0mm" padding="0mm" header="pgHeader" header-height="70mm" footer="pgFooter" footer-height="40mm">' +
       
        ' <table width="100%" style="font-size:8pt; page-break-inside: auto;"><tr><td align="center">' +

        '    <table width="94%" cellspacing="0" cellpadding="0" style="width:94%; margin-left: 20mm; page-break-inside: auto; table-layout:fixed; border-collapse:collapse; margin:0; font-size:9pt;">' +
        '    <thead style="display: table-header-group;">' +
        '      <tr style="border: 1pt solid #000; white-space: nowrap; height: 8mm; vertical-align: middle; page-break-inside: auto;">' +
        '        <th width="7%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; border-left: 1pt solid #000; ">Envio</th>' +
        '        <th width="18%" align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Cliente</th>' +
        '        <th width="8%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Pedido</th>' +
        '        <th width="8%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Num <br/> Pallets</th>' +
        '        <th width="8%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Num <br/> Cajas</th>' +
        '        <th width="8%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Num <br/> Piezas</th>' +
        '        <th width="9%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Tipo</th>' +
        '        <th width="12%" align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Poblacion</th>' +
        '        <th width="7%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Envio</th>' +
        '        <th width="7%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Peso</th>' +
        '        <th width="8%"  align="center" style="text-align:center; vertical-align: middle; border-right: 1pt solid #000; ">Monto</th>' +
        '      </tr>' +
        '    </thead>' +
        '    <tbody style="display: table-row-group;">' +
        '      ' + detailRowsHtml +
        '    </tbody>' +
        '    </table>' +
        '   </td></tr></table>' +

        '  </body>' +
        '</pdf>'
      );
    } catch (e) {
      log.error("EtiquetaIdentificacionPT", "Error: " + e.toString());
      throw e;
    }
  }

  function writeJson(response, payload) {
    response.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
    response.write(JSON.stringify(payload || {}));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  return {
    onRequest
  };
});
