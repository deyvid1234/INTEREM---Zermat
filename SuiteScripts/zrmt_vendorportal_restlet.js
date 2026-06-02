/**
 * @NApiVersion 2.1
 * @NScriptType Restlet
 * @NModuleScope Public
 */
define(['N/search','N/record','N/runtime','N/format','N/log'], (search, record, runtime, format, log) => {

  // ==========================
  //  CONFIG – AJUSTA AQUÍ
  // ==========================
  const FIELDS = {
    // Proveedor (vendor)
    VENDOR: {
      RFC: 'custentity_mx_rfc',      // RFC del proveedor (ajustar)
      TIPO: 'isperson',              // Ejemplo: usa isperson/issubsidiary o tu propio campo "Tipo" si existe
      ES_COLABORADOR: 'custentity_zrmt_es_colaborador',
      DIAS_CREDITO: 'terms',         // O usa un campo custom de días de crédito
      NOMBRE: 'companyname',
      EMAIL: 'email',
      ACTIVO: 'isinactive'
    },
    // Órdenes de Compra (purchaseorder)
    PO: {
      RFC_FROM_VENDOR: 'custentity_mx_rfc', // tomado por join supplier
      FECHA: 'trandate',
      MONEDA: 'currency',
      NUMERO: 'tranid',
      // Líneas:
      LINE: {
        ITEM: 'item',
        DESCRIPCION: 'description',
        CANTIDAD: 'quantity',
        SKU: 'itemid' // vía join con item
      }
    },
    // Recepciones (itemreceipt)
    IR: {
      RFC_FROM_VENDOR: 'custentity_mx_rfc', // vendor join
      MONEDA: 'currency',
      TIPO_CAMBIO: 'exchangerate',
      ESTADO: 'status', // mapearemos a etiquetas del doc
      TOTAL: 'total',
      SUBTOTAL: 'amount', // sumaremos líneas
      IMPUESTOS: 'taxamount'
    },
    // Factura Proveedor (vendorbill)
    VB: {
      UUID: 'custbody_mx_inbound_bill_uuid',    // Ajustar al campo UUID de tu localización MX
      METODO_PAGO: 'custbody_mx_txn_method_payment', // o el que uses
      SERIE: 'custbody_serie',          // si existe; si no, usa custom
      FOLIO: 'custbody_folio',          // idem
      RFC_VENDOR_JOIN: 'custentity_mx_rfc'
    },
    // Vendor Payment
    VPAY: {
      RFC_EMISOR: 'taxregistrationnumber', // RFC emisor Zermat (puede venir de subsidiary o company info)
      RFC_RECEPTOR: 'custentity_mx_rfc',   // join vendor
      FORMA_PAGO: 'custbody_mx_txn_method_payment', // custom/estándar segun localización
      MONEDA: 'currency',
      TC: 'exchangerate',
      ESTATUS: 'status'
    },
    // Empleado/Colaborador (employee) – para anticipos
    EMP: {
      EMAIL: 'email',
      RFC: 'custentity_mx_rfc' // si lo llevan
    }
  };

  // ==========================
  //  Helpers generales
  // ==========================
  const success = (data) => ({ success: true, data });
  const err = (message, details) => ({ success: false, error: { message, details } });

  const parseDateYYYYMMDD = (yyyymmdd) => {
    if (!yyyymmdd || String(yyyymmdd).length !== 8) return null;
    const y = +yyyymmdd.slice(0,4);
    const m = +yyyymmdd.slice(4,6);
    const d = +yyyymmdd.slice(6,8);
    return new Date(y, m - 1, d);
  };

  const toYYYYMMDD = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = (`0${dateObj.getMonth()+1}`).slice(-2);
    const d = (`0${dateObj.getDate()}`).slice(-2);
    return `${y}${m}${d}`;
  };

  const number = (v) => (v === null || v === '' || isNaN(+v)) ? 0.0 : +v;

  const resolveDateWindow = (params) => {
    const today = new Date();
    const dStart = params?.fechaInicio ? parseDateYYYYMMDD(params.fechaInicio) : null;
    const dEnd   = params?.fechaFin     ? parseDateYYYYMMDD(params.fechaFin)   : null;

    const start = dStart || dEnd || today;
    const end   = dEnd   || dStart || today;

    const fromStr = format.format({ value: start, type: format.Type.DATE });
    const toStr   = format.format({ value: end,   type: format.Type.DATE });
    return { fromStr, toStr };
  };


  // ==========================
  //  PROVEEDORES – GET /proveedores
  // ==========================
  function listActiveVendors(params) {
    const filters = [['isinactive','is','F']];
    if (params.RFC) filters.push('AND',['custentity_mx_rfc','is', String(params.RFC)]);
    if (params.id)  filters.push('AND',['internalid','anyof', String(params.id)]);

    const result = [];
    search.create({
      type: search.Type.VENDOR,
      filters,
      columns: [
        'internalid',
        FIELDS.VENDOR.RFC,
        FIELDS.VENDOR.NOMBRE,
        FIELDS.VENDOR.EMAIL,
        FIELDS.VENDOR.DIAS_CREDITO,
        FIELDS.VENDOR.ES_COLABORADOR
      ]
    }).run().each(r => {
      result.push({
        ClaveProveedor: r.getValue('internalid'),
        RFCProveedor: r.getValue(FIELDS.VENDOR.RFC) || '',
        Tipo: r.getValue(FIELDS.VENDOR.ES_COLABORADOR) ? 'Colaborador' : 'Proveedor',
        DiasCredito: parseInt(r.getText(FIELDS.VENDOR.DIAS_CREDITO)) || 0,
        Nombre: r.getValue(FIELDS.VENDOR.NOMBRE) || '',
        Email: r.getValue(FIELDS.VENDOR.EMAIL) || ''
      });
      return true;
    });

    return success(result);
  }

  // ==========================
  //  ÓRDENES – GET /ordenes
  // ==========================
  function listPurchaseOrders(params) {
    const { fromStr, toStr } = resolveDateWindow(params);

    const filters = [
      ["type","anyof","PurchOrd"], "AND",
      ["taxline","is","F"], "AND",
      ["mainline","is","F"], "AND",
      ["trandate","within", fromStr, toStr]
    ];

    if (params && params.RFC) {
      filters.push("AND", ["vendor.custentity_mx_rfc","is", String(params.RFC)]);
    }

    const columns = [
      'internalid',
      { name: 'custentity_mx_rfc', join: 'vendor' },
      'trandate',
      'currency',
      'tranid',
      'linesequencenumber',
      'item',
      'quantity',
      { name: 'displayname', join: 'item' }
    ];

    const mapByPO = Object.create(null);

    search.create({ type: 'transaction', filters, columns })
        .run()
        .each(r => {
          const poId   = r.getValue('internalid');
          const rfc    = r.getValue({ name:'custentity_mx_rfc', join:'vendor' }) || '';
          const fechaStr = r.getValue('trandate');
          const fechaObj = fechaStr ? format.parse({ value: fechaStr, type: format.Type.DATE }) : null;
          const divisa = r.getText('currency') || '';
          const ocNum  = r.getValue('tranid') || '';

          const lineaIdx  = r.getValue('linesequencenumber') || '';
          const itemText  = r.getText('item') || '';
          const qty       = Number(r.getValue('quantity') || 0);
          const descItem  = r.getValue({ name:'displayname', join:'item' }) || '';

          if (!mapByPO[poId]) {
            mapByPO[poId] = {
              idOC: poId,
              RFC: rfc,
              FechaOC: fechaObj ? toYYYYMMDD(fechaObj) : '',
              Divisa: divisa,
              OC: ocNum,
              Despacho: '',
              lineas: []
            };
          }

          mapByPO[poId].lineas.push({
            Linea: lineaIdx,
            Codigo: itemText,
            Descripcion: descItem || itemText,
            CantidadSolicitada: qty
          });

          return true;
        });

    const result = Object.values(mapByPO);
    return success(result);
  }


  function getVendorRFC(poid) {
    const sr = search.create({
      type: 'transaction',
      filters: [['internalid','anyof',poid],'AND',['mainline','is','T']],
      columns: [{name: FIELDS.VENDOR.RFC, join: 'vendor'}]
    }).run().getRange({start:0,end:1});
    return sr && sr[0] ? sr[0].getValue({name: FIELDS.VENDOR.RFC, join:'vendor'}) : '';
  }

  function getPurchaseOrderLines(poid) {
    const lines = [];
    search.create({
      type: 'transaction',
      filters: [['internalid','anyof',poid], 'AND', ['mainline','is','F']],
      columns: ['line','item','quantity','description',{name:'itemid',join:'item'}]
    }).run().each(r => {
      lines.push({
        line: r.getValue('line'),
        sku: r.getValue({name:'itemid', join:'item'}) || '',
        descripcion: r.getValue('description') || '',
        cantidad: r.getValue('quantity') || 0
      });
      return true;
    });
    return lines;
  }

  function listReceipts(params) {
    const { fromStr, toStr } = resolveDateWindow(params);

    const qualityStatusByIR = Object.create(null);
    const approvedIRIds = new Set();
    try {
      search.create({
        type: 'customrecord_qm_inv_results',
        filters: [
          ["custrecord_qm_inv_results_inv_trans.type", "anyof", "ItemRcpt"], "AND",
          ["custrecord_qm_inv_results_inv_trans.mainline", "is", "T"], "AND",
          ["custrecord_qm_inv_results_inv_trans.trandate", "within", fromStr, toStr]
        ],
        columns: ['custrecord_qm_inv_results_inv_trans', 'custrecord_qm_inv_results_status']
      }).run().each(r => {
        const irId = r.getValue('custrecord_qm_inv_results_inv_trans');
        const status = r.getValue('custrecord_qm_inv_results_status');

        if (irId) {
          if (!qualityStatusByIR[irId]) {
            qualityStatusByIR[irId] = [];
          }
          qualityStatusByIR[irId].push(status);
        }
        return true;
      });

      for (const irId in qualityStatusByIR) {
        const statuses = qualityStatusByIR[irId];
        const allApproved = statuses.every(status => String(status) === '3');
        if (allApproved) {
          approvedIRIds.add(String(irId));
        }
      }
      log.audit('Approved IRs found', approvedIRIds.size);

      if (approvedIRIds.size === 0) {
        return success([]);
      }
    } catch (e) {
      log.error('Error getting approved receipts', e);
      return err('Error al obtener recepciones aprobadas', e.message || e);
    }

    const irFilters = [
      ["type","anyof","ItemRcpt"], "AND",
      ["mainline","is","F"], "AND",
      ["createdfrom.type","anyof","PurchOrd"], "AND",
      ["trandate","within", fromStr, toStr]
    ];
    if (params?.RFC)      irFilters.push("AND", ["vendor.custentity_mx_rfc","is", String(params.RFC)]);
    if (params?.poId)     irFilters.push("AND", ["createdfrom","anyof", String(params.poId)]);

    const irColumns = [
      "internalid","tranid",
      { name: "custentity_mx_rfc", join: "vendor" },
      "currency","exchangerate","trandate",
      "item","quantity","quantitybilled",
      "createdfrom"
    ];

    const irMap   = Object.create(null);
    const allPoIds = new Set();

    search.create({ type: "transaction", filters: irFilters, columns: irColumns })
        .run()
        .each(r => {
          const irId   = r.getValue("internalid");
          if (!approvedIRIds.has(String(irId))) {
            return true;
          }

          const irNum  = r.getValue("tranid") || "";
          const rfc    = r.getValue({ name: "custentity_mx_rfc", join: "vendor" }) || "";
          const moneda = r.getText("currency") || "";
          const tc     = Number(r.getValue("exchangerate") || 1);
          const trandateStr = r.getValue("trandate");
          const trandateObj = trandateStr ? format.parse({ value: trandateStr, type: format.Type.DATE }) : null;
          const fecha = trandateObj ? toYYYYMMDD(trandateObj) : "";
          const poId   = r.getValue("createdfrom");
          const itemId = r.getValue("item");
          const qty    = Number(r.getValue("quantity") || 0);
          const qtyBil = Number(r.getValue("quantitybilled") || 0);

          if (!irMap[irId]) {
            irMap[irId] = { irId, irNum, rfc, moneda, tc, fecha, poId, lineas: [] };
          }
          irMap[irId].lineas.push({ itemId, qty, qtyBil });
          if (poId) allPoIds.add(String(poId));
          return true;
        });

    if (Object.keys(irMap).length === 0) return success([]);

    const poAgg = Object.create(null);
    if (allPoIds.size > 0) {
      const poFilters = [
        ["type","anyof","PurchOrd"], "AND",
        ["mainline","is","F"], "AND",
        ["taxline","is","F"], "AND",
        ["internalid","anyof", Array.from(allPoIds)]
      ];
      const poColumns = ["internalid","item","fxamount","quantity","taxamount"];
      search.create({ type: "transaction", filters: poFilters, columns: poColumns })
          .run()
          .each(r => {
            const poId   = r.getValue("internalid");
            const itemId = r.getValue("item");
            const fxAmt  = Number(r.getValue("fxamount")  || 0);
            const qtyPO  = Number(r.getValue("quantity") || 0);
            const taxAmt = Math.abs(Number(r.getValue("taxamount") || 0));
            if (!poId || !itemId || qtyPO <= 0) return true;

            log.audit('Line Data', {poId, itemId, fxAmt, qtyPO, taxAmt});

            const key = `${poId}#${itemId}`;
            if (!poAgg[key]) poAgg[key] = { sumQty: 0, sumSub: 0, sumTax: 0 };
            poAgg[key].sumQty += qtyPO;
            poAgg[key].sumSub += fxAmt;
            poAgg[key].sumTax += taxAmt;
            return true;
          });
    }

    const pricing = Object.create(null);
    for (const key in poAgg) {
      const a = poAgg[key];
      const avgRate = a.sumQty > 0 ? a.sumSub / a.sumQty : 0;
      const taxUnit = a.sumQty > 0 ? a.sumTax / a.sumQty : 0;
      pricing[key] = { avgRate, taxUnit };
    }

    const out = [];
    for (const irId in irMap) {
      const rec = irMap[irId];
      let subtotal = 0, impuestos = 0, totalQty = 0, totalBilled = 0;

      for (const ln of rec.lineas) {
        const p = pricing[`${rec.poId}#${ln.itemId}`] || { avgRate: 0, taxUnit: 0 };
        subtotal  += ln.qty * p.avgRate;
        impuestos += ln.qty * p.taxUnit;
        totalQty  += ln.qty;
        totalBilled += Math.min(ln.qtyBil, ln.qty);
      }

      const total = subtotal + impuestos;
      let estadoFactura = "NOFACTURADA";
      if (totalQty > 0 && totalBilled >= totalQty)        estadoFactura = "FACTURADA";
      else if (totalBilled > 0 && totalBilled < totalQty) estadoFactura = "PARCIALMENTE_FACTURADA";

      out.push({
        Identificador: rec.irId,
        NumRecepcion: rec.irNum,
        RFCProveedor: rec.rfc,
        TasaIVA: subtotal > 0 ? Number((impuestos / subtotal).toFixed(6)) : 0,
        MontoSinImpuestos: Number(subtotal.toFixed(2)),
        Impuestos: Number(impuestos.toFixed(2)),
        ISRRetenido: 0,
        IVARetenido: 0,
        Total: Number(total.toFixed(2)),
        FechaInicio: rec.fecha,
        Moneda: rec.moneda,
        TipoCambio: rec.tc,
        Estado: "ENTREGADA",
        EstadoFactura: estadoFactura,
        Pais: "MX"
      });
    }

    return success(out);
  }

  function getRFCFromItemReceipt(irId) {
    const sr = search.create({
      type: 'transaction',
      filters: [['internalid','anyof',irId],'AND',['mainline','is','T']],
      columns: [{name: FIELDS.VENDOR.RFC, join:'vendor'}]
    }).run().getRange({start:0,end:1});
    return sr && sr[0] ? sr[0].getValue({name: FIELDS.VENDOR.RFC, join:'vendor'}) : '';
  }

  function getItemReceiptTotals(irId) {
    let subtotal = 0, tax = 0;
    search.create({
      type: 'transaction',
      filters: [['internalid','anyof',irId], 'AND', ['mainline','is','F']],
      columns: ['amount','taxamount']
    }).run().each(r => {
      subtotal += number(r.getValue('amount'));
      tax      += number(r.getValue('taxamount'));
      return true;
    });
    const taxRate = subtotal ? (tax / subtotal) : 0;
    return { subtotal, tax, taxRate };
  }

  function mapEstadoRecepcion(nsStatusText) {
    const s = (nsStatusText || '').toUpperCase();
    if (s.indexOf('FULLY') >= 0 || s.indexOf('BILLED') >= 0 || s.indexOf('RECEIVED') >= 0) return 'ENTREGADA';
    if (s.indexOf('PARTIALLY') >= 0) return 'ENTREGADA_PARCIALMENTE';
    if (s.indexOf('RETURN') >= 0 || s.indexOf('VOID') >= 0 || s.indexOf('CANCEL') >= 0) return 'DEVUELTA';
    return 'INGRESADA';
  }

  function getReceiptInvoiceState(irId) {
    const poId = getCreatedFrom(irId);
    if (!poId) return 'NOFACTURADA';
    const vbCount = search.create({
      type: 'vendorbill',
      filters: [['createdfrom','anyof',poId], 'AND', ['mainline','is','T']],
      columns: ['internalid']
    }).runPaged().count;
    return vbCount > 0 ? 'FACTURADA' : 'NOFACTURADA';
  }

  function getCreatedFrom(tranId) {
    const r = search.create({
      type: 'transaction',
      filters: [['internalid','anyof',tranId],'AND',['mainline','is','T']],
      columns: ['createdfrom']
    }).run().getRange({start:0,end:1});
    return r && r[0] ? r[0].getValue('createdfrom') : null;
  }

  // ==========================
  //  FACTURAS – POST /factura
  // ==========================
  function createVendorBill(body) {
    const {
      Identificador, RFC, Fecha, folio, serie, metodopago, uuid, idrecepcion
    } = body || {};

    if (!idrecepcion || !Array.isArray(idrecepcion) || idrecepcion.length === 0) {
      return err('idrecepcion debe ser un array con al menos un ID de recepción');
    }

    if (existsTransactionByUUID(uuid)) {
      return err('UUID ya existe en transacciones', { uuid });
    }

    const poId = getCreatedFrom(idrecepcion[0]);
    if (!poId) return err('La recepción no proviene de una Orden de Compra', { idrecepcion: idrecepcion[0] });

    for (let i = 1; i < idrecepcion.length; i++) {
      const currentPoId = getCreatedFrom(idrecepcion[i]);
      if (currentPoId !== poId) {
        return err('Todas las recepciones deben pertenecer a la misma Orden de Compra', {
          idrecepcion: idrecepcion[i],
          expectedPO: poId,
          foundPO: currentPoId
        });
      }
    }

    // Transformar PO → Vendor Bill
    const vb = record.transform({
      fromType: record.Type.PURCHASE_ORDER,
      fromId: poId,
      toType: record.Type.VENDOR_BILL,
      isDynamic: false
    });

    // Validar RFC del proveedor
    const poVendor = vb.getValue({ fieldId: 'entity' });
    const poRFC = getVendorRFCFromId(poVendor);
    if (String(poRFC || '').toUpperCase() !== String(RFC || '').toUpperCase()) {
      return err('El RFC no corresponde al proveedor de la OC', { RFC, poRFC, poVendor, poId });
    }

    // Un solo recorrido: obtener orderlines, qty y lotes de todas las recepciones
    const receiptData = buildReceiptData(idrecepcion);

    if (receiptData.orderLines.size === 0) {
      return err('No se encontraron líneas en las recepciones proporcionadas', { idrecepcion });
    }

    log.audit('receiptData', receiptData);

    // ── 1. Filtrar líneas que no aplican ────────────────────────────────
    const lineCount = vb.getLineCount({ sublistId: 'item' });
    for (let i = lineCount - 1; i >= 0; i--) {
      const orderLine = String(vb.getSublistValue({
        sublistId: 'item',
        fieldId: 'orderline',
        line: i
      }) || '');

      if (!receiptData.orderLines.has(orderLine)) {
        vb.removeLine({ sublistId: 'item', line: i });
      }
    }

    const finalLineCount = vb.getLineCount({ sublistId: 'item' });
    if (finalLineCount === 0) {
      return err('No hay líneas válidas en la factura después de aplicar las recepciones', { idrecepcion });
    }

    // ── 2. Setear quantity + reconstruir inventory detail ────────────────
    for (let i = 0; i < finalLineCount; i++) {

      const vbOrderLine = String(vb.getSublistValue({
        sublistId: 'item',
        fieldId: 'orderline',
        line: i
      }) || '');

      // Setear cantidad real de las recepciones
      const qtyReal = receiptData.qtyMap[vbOrderLine];
      if (qtyReal) {
        vb.setSublistValue({
          sublistId: 'item',
          fieldId: 'quantity',
          line: i,
          value: qtyReal
        });
      }

      // Reconstruir inventory detail
      let invDetail;
      try {
        invDetail = vb.getSublistSubrecord({
          sublistId: 'item',
          fieldId: 'inventorydetail',
          line: i
        });
      } catch(e) {
        log.debug('Sin inventorydetail en linea ' + i, e.message);
        continue;
      }

      if (!invDetail) continue;

      // Borrar todos los lotes que trajo la PO
      const detailLines = invDetail.getLineCount({ sublistId: 'inventoryassignment' });
      for (let d = detailLines - 1; d >= 0; d--) {
        invDetail.removeLine({ sublistId: 'inventoryassignment', line: d });
      }

      // Agregar los lotes reales desde receiptData
      const lots = receiptData.lotsMap[vbOrderLine] || [];
      lots.forEach(function(lot, newLine) {
        invDetail.setSublistValue({
          sublistId: 'inventoryassignment',
          fieldId: 'receiptinventorynumber',
          line: newLine,
          value: lot.lotNum
        });
        invDetail.setSublistValue({
          sublistId: 'inventoryassignment',
          fieldId: 'quantity',
          line: newLine,
          value: lot.qty
        });
        log.audit('Lote agregado a VB', { vbLinea: i, lote: lot.lotNum, qty: lot.qty });
      });
    }

    // ── 3. Encabezado ────────────────────────────────────────────────────
    if (Fecha) {
      const d = parseDateYYYYMMDD(String(Fecha));
      if (d) vb.setValue({ fieldId: 'trandate', value: d });
    }
    vb.setValue({ fieldId: 'externalid', value: String(Identificador || '') });

    const serieFollio = [serie, folio].filter(Boolean).join('-');
    const tranid = serieFollio || uuid || '';
    vb.setValue({ fieldId: 'tranid', value: tranid });

    if (FIELDS.VB.SERIE)       vb.setValue({ fieldId: FIELDS.VB.SERIE,       value: serie      || '' });
    if (FIELDS.VB.FOLIO)       vb.setValue({ fieldId: FIELDS.VB.FOLIO,       value: folio      || '' });
    if (FIELDS.VB.METODO_PAGO) vb.setValue({ fieldId: FIELDS.VB.METODO_PAGO, value: metodopago || '' });
    if (FIELDS.VB.UUID)        vb.setValue({ fieldId: FIELDS.VB.UUID,        value: uuid       || '' });

    // ── 4. Guardar ───────────────────────────────────────────────────────
    const vbId = vb.save({ enableSourcing: true, ignoreMandatoryFields: true });

    // ── 5. Actualizar recepciones con número real de la factura ──────────
    // Leer tranid directamente del registro guardado para garantizar el valor real de NS
    const vbSaved = record.load({ type: record.Type.VENDOR_BILL, id: vbId, isDynamic: false });
    const vbNum = vbSaved.getValue({ fieldId: 'tranid' }) || String(vbId);
    updateReceiptsWithBillId(idrecepcion, vbNum);

    return success({
      estatus: 'validada',
      idVendorBill: vbId,
      Identificador, RFC, Fecha, folio, serie, metodopago, uuid, idrecepcion, tranid
    });
  }

  // ── Helper unificado: un solo recorrido por todas las recepciones ─────
  // Retorna:
  //   orderLines → Set de orderlines presentes en las recepciones
  //   qtyMap     → { orderline: qtyTotal }
  //   lotsMap    → { orderline: [ { lotNum, qty }, ... ] }
  function buildReceiptData(receiptIds) {
    const orderLines = new Set();
    const qtyMap     = Object.create(null);
    const lotsMap    = Object.create(null);

    for (const receiptId of receiptIds) {
      try {
        const ir = record.load({
          type: record.Type.ITEM_RECEIPT,
          id: receiptId,
          isDynamic: false
        });

        const lineCount = ir.getLineCount({ sublistId: 'item' });
        for (let line = 0; line < lineCount; line++) {

          const orderLine = String(ir.getSublistValue({ sublistId: 'item', fieldId: 'orderline', line }) || '');
          const qty       = Number(ir.getSublistValue({ sublistId: 'item', fieldId: 'quantity',  line }) || 0);

          if (!orderLine || qty <= 0) continue;

          // Acumular orderline y qty
          orderLines.add(orderLine);
          qtyMap[orderLine] = (qtyMap[orderLine] || 0) + qty;

          // Leer lotes del inventory detail
          if (!lotsMap[orderLine]) lotsMap[orderLine] = [];

          try {
            const invDetail = ir.getSublistSubrecord({
              sublistId: 'item',
              fieldId: 'inventorydetail',
              line
            });

            if (!invDetail) continue;

            const detailLines = invDetail.getLineCount({ sublistId: 'inventoryassignment' });
            for (let d = 0; d < detailLines; d++) {
              const lotNum = invDetail.getSublistValue({ sublistId: 'inventoryassignment', fieldId: 'receiptinventorynumber', line: d });
              const lotQty = Number(invDetail.getSublistValue({ sublistId: 'inventoryassignment', fieldId: 'quantity', line: d }) || 0);

              if (lotNum && lotQty > 0) {
                lotsMap[orderLine].push({ lotNum, qty: lotQty });
              }
            }
          } catch(e) {
            log.debug('Sin inventorydetail en IR ' + receiptId + ' linea ' + line, e.message);
          }
        }
      } catch(e) {
        log.error('Error en buildReceiptData', { receiptId, error: e.message || e });
      }
    }

    return { orderLines, qtyMap, lotsMap };
  }

  function existsTransactionByUUID(uuid) {
    if (!uuid) return false;
    const count = search.create({
      type: 'transaction',
      filters: [[FIELDS.VB.UUID,'is', String(uuid)], 'AND', ['mainline','is','T']],
      columns: ['internalid']
    }).runPaged().count;
    return count > 0;
  }

  // ── Actualizar recepciones con el ID de la factura generada ──────────
  function updateReceiptsWithBillId(receiptIds, billId) {
    const results = { success: [], errors: [] };

    for (const receiptId of receiptIds) {
      try {
        record.submitFields({
          type: record.Type.ITEM_RECEIPT,
          id: receiptId,
          values: {
            custbody_int_remision_factura: String(billId)
          }
        });
        results.success.push(receiptId);
        log.audit('Recepción actualizada con factura', { receiptId, billId });
      } catch(e) {
        results.errors.push({ receiptId, error: e.message || e.toString() });
        log.error('Error actualizando recepción', { receiptId, billId, error: e.message || e });
      }
    }

    return results;
  }

  // ==========================
  //  EXPENSE REPORT – POST /expensereport
  // ==========================
  function createExpenseReport(body) {
    const {
      identificador,
      employee,
      currency,
      expenses,
    } = body || {};

    if (!employee) return err('employee requerido');
    if (!expenses || !Array.isArray(expenses) || expenses.length === 0) {
      return err('expenses debe ser un array con al menos una línea');
    }

    try {
      const employeeId = findEmployeeId(employee);
      if (!employeeId) {
        return err('Empleado no encontrado', { employeeId: employee });
      }

      // Cargar todos los taxcodes válidos en un Set — una sola búsqueda
      const validTaxCodes = new Set();
      search.create({
        type: 'salestaxitem',
        filters: [['isinactive', 'is', 'F']],
        columns: ['internalid']
      }).run().each(r => {
        validTaxCodes.add(String(r.getValue('internalid')));
        return true;
      });

      // Validar COD_impuesto de cada línea en O(1) antes de crear nada
      for (let i = 0; i < expenses.length; i++) {
        const cod = expenses[i].COD_impuesto;
        if (cod && !validTaxCodes.has(String(cod))) {
          return err('COD_impuesto invalido en linea ' + i, {
            linea: i,
            COD_impuesto: cod
          });
        }
      }

      const er = record.create({
        type: record.Type.EXPENSE_REPORT,
        isDynamic: false
      });

      er.setValue({ fieldId: 'entity', value: employeeId });

      if (identificador) {
        er.setValue({ fieldId: 'tranid', value: String(identificador) });
        er.setValue({ fieldId: 'externalid', value: String(identificador) });
      }

      const currencyId = findCurrencyByCode(currency);
      if (currencyId) {
        er.setValue({ fieldId: 'currency', value: currencyId });
      }

      for (let i = 0; i < expenses.length; i++) {
        const exp = expenses[i];

        er.setSublistValue({
          sublistId: 'expense',
          fieldId: 'currency',
          line: i,
          value: currencyId
        });

        er.setSublistValue({
          sublistId: 'expense',
          fieldId: 'category',
          line: i,
          value: exp.Category || ''
        });

        er.setSublistValue({
          sublistId: 'expense',
          fieldId: 'amount',
          line: i,
          value: number(exp.Amount || 0)
        });

        if (exp.COD_impuesto) {
          er.setSublistValue({
            sublistId: 'expense',
            fieldId: 'taxcode',
            line: i,
            value: exp.COD_impuesto
          });
        }

        if (exp.Depto) {
          er.setSublistValue({
            sublistId: 'expense',
            fieldId: 'department',
            line: i,
            value: exp.Depto
          });
        }

        if (exp.Clase) {
          er.setSublistValue({
            sublistId: 'expense',
            fieldId: 'class',
            line: i,
            value: exp.Clase
          });
        }

        if (exp.codigo_de_proyecto) {
          er.setSublistText({
            sublistId: 'expense',
            fieldId: 'custcolcodigo_proyecto_zmrt',
            line: i,
            text: exp.codigo_de_proyecto
          });
        }

        if (exp.Proveedor) {
          er.setSublistValue({
            sublistId: 'expense',
            fieldId: 'custcol_mx_vendor',
            line: i,
            value: exp.Proveedor
          });
        }

        if (exp.UUID) {
          er.setSublistValue({
            sublistId: 'expense',
            fieldId: 'custcoluuid_expense_report',
            line: i,
            value: exp.UUID
          });
        }
      }

      const erId = er.save({
        enableSourcing: true,
        ignoreMandatoryFields: true
      });

      return success({
        estatus: 'creado',
        idExpenseReport: erId,
        identificador,
        employeeId: employee,
        lineas: expenses.length
      });

    } catch (e) {
      log.error('createExpenseReport error', e);
      return err('Error al crear Expense Report', e.message || e);
    }
  }

  function findEmployeeId(ref) {
    if (!ref) return null;

    const r = search.create({
      type: 'employee',
      filters: [
        ['email', 'is', ref]
      ],
      columns: ['internalid']
    }).run().getRange({start: 0, end: 1});

    if (r && r.length) return +r[0].getValue('internalid');

    return null;
  }

  function findCurrencyByCode(currencyCode) {
    if (!currencyCode) return null;
    const rs = search.create({
      type: search.Type.CURRENCY,
      filters: [['symbol', 'is', String(currencyCode)]],
      columns: ['internalid']
    }).run().getRange({ start: 0, end: 1 });

    return rs && rs[0] ? rs[0].getValue('internalid') : null;
  }

  function findVendorByRFC(rfc) {
    if (!rfc) return null;
    const rs = search.create({
      type: search.Type.VENDOR,
      filters: [['isinactive','is','F'],'AND',[FIELDS.VENDOR.RFC,'is', String(rfc)]],
      columns: ['internalid']
    }).run().getRange({start:0,end:1});
    return rs && rs[0] ? rs[0].getValue('internalid') : null;
  }

  function getVendorRFCFromId(vendorId) {
    const rs = search.create({
      type: search.Type.VENDOR,
      filters: [['internalid','anyof', vendorId]],
      columns: [FIELDS.VENDOR.RFC]
    }).run().getRange({start:0,end:1});
    return rs && rs[0] ? rs[0].getValue(FIELDS.VENDOR.RFC) : '';
  }

  function aggregateReceiptQuantitiesByItem(receiptIds) {
    const map = {};
    search.create({
      type: 'transaction',
      filters: [['internalid','anyof', receiptIds], 'AND', ['mainline','is','F']],
      columns: ['item','quantity']
    }).run().each(r => {
      const item = String(r.getValue('item'));
      const qty  = number(r.getValue('quantity'));
      map[item] = (map[item] || 0) + qty;
      return true;
    });
    return map;
  }

  function previewTotals(vbRec) {
    let subtotal = 0, impuestos = 0;
    const n = vbRec.getLineCount({ sublistId:'item' });
    for (let i = 0; i < n; i++) {
      const amount = number(vbRec.getSublistValue({ sublistId:'item', fieldId:'amount', line:i }));
      const tax1   = number(vbRec.getSublistValue({ sublistId:'item', fieldId:'tax1amt', line:i }));
      subtotal += amount;
      impuestos += tax1;
    }
    return { subtotal, iva: impuestos, total: subtotal + impuestos };
  }

  // ==========================
  //  PAGOS – GET /pagos
  // ==========================
  function listPayments(params) {
    const { fromStr, toStr } = resolveDateWindow(params);
    log.audit('fechas', { fromStr, toStr });

    const filters = [
      ['type','anyof','VendPymt'],'AND',
      ['mainline','is','T'], 'AND',
      ["trandate","within", fromStr, toStr]
    ];
    if (params.RFCReceptor) {
      filters.push('AND', ['vendor.' + FIELDS.VENDOR.RFC, 'is', String(params.RFCReceptor)]);
    }

    const out = [];
    search.create({
      type: 'transaction',
      filters,
      columns: ['internalid','tranid','trandate',FIELDS.VPAY.MONEDA,FIELDS.VPAY.TC,FIELDS.VPAY.ESTATUS,'fxamount',
        {name: FIELDS.VENDOR.RFC, join: 'vendor'}]
    }).run().each(r => {
      const payId = r.getValue('internalid');
      const detalle = readPaymentApply(payId);
      const trandateStr = r.getValue('trandate');
      const trandateObj = trandateStr ? format.parse({ value: trandateStr, type: format.Type.DATE }) : null;

      out.push({
        identificador: payId,
        RFCEmisor: getCompanyRFC() || '',
        RFCReceptor: r.getValue({name: FIELDS.VENDOR.RFC, join:'vendor'}) || '',
        Referencia: r.getValue('tranid') || '',
        FormaPago: r.getText(FIELDS.VPAY.FORMA_PAGO) || '',
        FechaPago: trandateObj ? toYYYYMMDD(trandateObj) : '',
        Monto: Math.abs(number(r.getValue('fxamount') || 0)),
        Estatus: r.getText(FIELDS.VPAY.ESTATUS) || '',
        Moneda: r.getText(FIELDS.VPAY.MONEDA) || '',
        TipoCambio: r.getValue(FIELDS.VPAY.TC) || '',
        Detalle: detalle
      });
      return true;
    });

    return success(out);
  }

  function getCompanyRFC() {
    try {
      return '';
    } catch (e) { return ''; }
  }

  function readPaymentApply(payId) {
    const det = [];
    const p = record.load({ type: record.Type.VENDOR_PAYMENT, id: payId, isDynamic: false });
    const n = p.getLineCount({ sublistId: 'apply' });
    for (let i = 0; i < n; i++) {
      const applied = p.getSublistValue({ sublistId:'apply', fieldId:'apply', line:i });
      if (applied !== true && applied !== 'T') continue;
      const docId   = p.getSublistValue({ sublistId:'apply', fieldId:'internalid', line:i });
      const amount  = number(p.getSublistValue({ sublistId:'apply', fieldId:'amount', line:i }));

      const info = getAppliedDocInfo(docId);

      det.push({
        Identificador: String(docId),
        UUID: info.uuid || '',
        Serie: info.serie || '',
        Folio: info.folio || '',
        MetodoPago: info.metodo || '',
        MontoPago: amount
      });
    }
    return det;
    function getAppliedDocInfo(docId) {
      try {
        const t = record.load({ type: record.Type.VENDOR_BILL, id: docId, isDynamic: false });
        return {
          uuid:  FIELDS.VB.UUID ? (t.getValue(FIELDS.VB.UUID) || '') : '',
          serie: FIELDS.VB.SERIE ? (t.getValue(FIELDS.VB.SERIE) || '') : '',
          folio: FIELDS.VB.FOLIO ? (t.getValue(FIELDS.VB.FOLIO) || '') : '',
          metodo: FIELDS.VB.METODO_PAGO ? (t.getText(FIELDS.VB.METODO_PAGO) || '') : ''
        };
      } catch (e) { return {}; }
    }
  }

  // ==========================
  //  ANTICIPOS – GET /anticipos
  // ==========================
  function listAdvances(params) {
    const { fromStr, toStr } = resolveDateWindow(params);

    try {
      const acc = Object.create(null);

      search.create({
        type: 'vendorprepayment',
        filters: [
          ['trandate','within', fromStr, toStr]
        ],
        columns: [
          'internalid',
          'mainline',
          'tranid',
          'trandate',
          'fxamount',
          'currency',
          'exchangerate',
          'status',
          'memo',
          { name: 'email', join: 'vendor' },
          { name: 'custentity_mx_rfc', join: 'vendor' },
          { name: 'fxamount', join: 'applyingTransaction' }
        ]
      }).run().each(r => {
        const id       = r.getValue('internalid');
        const isMain   = r.getValue('mainline') === '*';

        if (!acc[id]) {
          acc[id] = {
            identificador: id,
            NumDocumento: '',
            Email: '',
            Rfc: '',
            Descripción: '',
            Monto: 0,
            Moneda: '',
            TipoCambio: 1,
            FechaDocumento: '',
            Estado: '',
            _aplicadoFX: 0
          };
        }

        if (isMain) {
          const trandateStr = r.getValue('trandate');
          const trandate = trandateStr ? format.parse({ value: trandateStr, type: format.Type.DATE }) : null;

          acc[id].NumDocumento   = r.getValue('tranid') || '';
          acc[id].Descripción    = r.getValue('memo') || '';
          acc[id].Email          = r.getValue({ name: 'email', join: 'vendor' }) || '';
          acc[id].Rfc            = r.getValue({ name: 'custentity_mx_rfc', join: 'vendor' }) || '';
          acc[id].Moneda         = r.getText('currency') || '';
          acc[id].TipoCambio     = number(r.getValue('exchangerate') || 1);
          acc[id].EstadoNS       = r.getValue('status') || '';
          acc[id].Monto          = Math.abs(number(r.getValue('fxamount') || 0));
          acc[id].FechaDocumento = trandate ? toYYYYMMDD(trandate) : '';
        } else {
          const appliedFxThisRow = number(r.getValue({ name: 'fxamount', join: 'applyingTransaction' }) || 0);
          if (appliedFxThisRow) acc[id]._aplicadoFX += Math.abs(appliedFxThisRow);
        }

        return true;
      });

      const out = Object.keys(acc).map(id => {
        const row = acc[id];
        const aplicado = Number((row._aplicadoFX || 0).toFixed(2));
        const saldo    = Number((row.Monto - (row._aplicadoFX || 0)).toFixed(2));
        delete row._aplicadoFX;

        let EstadoZermat;
        switch (row.EstadoNS) {
          case 'paid':              EstadoZermat = 'DISPONIBLE';             break;
          case 'partiallyApplied': EstadoZermat = 'PARCIALMENTE_IMPUTADO';  break;
          case 'applied':          EstadoZermat = 'IMPUTADO';               break;
          default:                 EstadoZermat = 'DISPONIBLE';
        }
        delete row.EstadoNS;

        return {
          ...row,
          Estado: EstadoZermat,
          MontoAplicado: aplicado,
          MontoSaldo: saldo
        };
      });

      return success(out);
    } catch (e) {
      return success([]);
    }
  }

  // ==========================
  //  ROUTER
  // ==========================
  function routeGET(params) {
    switch ((params.endpoint || '').toLowerCase()) {
      case 'proveedores': return listActiveVendors(params);
      case 'ordenes':     return listPurchaseOrders(params);
      case 'recepciones': return listReceipts(params);
      case 'pagos':       return listPayments(params);
      case 'anticipos':   return listAdvances(params);
      default: return err('Endpoint no soportado (GET)', { esperado: ['/proveedores','/ordenes','/recepciones','/pagos','/anticipos'] });
    }
  }

  function routePOST(body) {
    switch ((body && body.endpoint || '').toLowerCase()) {
      case 'factura':       return createVendorBill(body);
      case 'expensereport': return createExpenseReport(body);
      default: return err('Endpoint no soportado (POST)', { esperado: ['/factura','/expensereport'] });
    }
  }

  return {
    get: (params) => {
      try { return routeGET(params || {}); }
      catch(e){ log.error('GET error', e); return err('Error interno', e.message || e); }
    },
    post: (body) => {
      try { return routePOST(body || {}); }
      catch(e){ log.error('POST error', e); return err('Error interno', e.message || e); }
    }
  };
});