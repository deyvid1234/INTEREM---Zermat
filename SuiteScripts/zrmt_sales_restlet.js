/**
 * @NApiVersion 2.1
 * @NScriptType Restlet
 * @NModuleScope Public
 */
define(['N/record','N/search','N/log'], (record, search, log) => {

  // ==========================
  //  MAPEOS Y CONSTANTES
  // ==========================
  const MAP = {
    "header": [
      { "zermat": "ORIGEN", "id": "custbody_zrmt_origen" },
      { "zermat": "ID_PEDIDO", "id": "custbodyid_pedido_zermat" },
      { "zermat": "CONSIGNACION", "id": "custbody_zrmt_tipo_venta" },
      { "zermat": "ID_TIPO_PEDIDO", "id": "custbodycustomlist_zrmt_tipo_de_orden" },
      //{ "zermat": "ID_CLIENTE", "id": "entity" },
      { "zermat": "ID_DIRECCION_FACTURACIÓN", "id": "billaddresslist" },
      { "zermat": "ID_DIRECCION_ENVIO", "id": "shipaddresslist" },
      { "zermat": "DIVISA", "id": "currency" },
      { "zermat": "INSTRUCCIONES_ENVIO", "id": "memo" },
      { "zermat": "UBICACION", "id": "location" },
      { "zermat": "SUBSIDIARIA", "id": "subsidiary" }
    ],
    "line": [
      { "zermat": "ID_LINEA_ORIGEN", "id": "custcol_zrmt_soid_lineorigen" },
      { "zermat": "ID_ARTICULO", "id": "item" },
      { "zermat": "CANTIDAD_PEDIDA", "id": "quantity" },
      //{ "zermat": "UNIDAD_MEDIDA", "id": "units" },
      { "zermat": "PRECIO", "id": "rate" },
      { "zermat": "ID_LISTA_PRECIO", "id": "price" },
      { "zermat": "PRECIO_CATALOGO", "id": "custcol_zrmt_so_precio_c_dcto" },
      { "zermat": "FAMILIA_DESCUENTO", "id": "custcol_zrmt_so_familia_dcto" },
      { "zermat": "CODIGO_COMERCIAL", "id": "custcol_zrmt_so_cod_comercial" },
      { "zermat": "COMPONENTE_PAQUETE", "id": "custcol_zrmt_comp_paq" },
      { "zermat": "CODIGO_PAQUETE", "id": "custcol_zrmt_so_codpaquete" },
      { "zermat": "DESCUENTO", "id": "custcol_zrmt_descuento" },
      { "zermat": "TECNICA", "id": "custcol_zrmt_so_tecnica" }
    ],
    "internal_required": []
  };

  const F = {
    EXTERNAL_ID: 'externalid',
    ENTITY: 'entity',
    FORM: 'customform',
    TRANDATE: 'trandate',
    CURRENCY: 'currency',
    CLASS: 'class',
    DEPT: 'department',
    LOCATION: 'location',
    SUBSIDIARY: 'subsidiary',
    MEMO: 'memo',
    BILLADDRLIST: 'billaddresslist',
    SHIPADDRLIST: 'shipaddresslist',
    ITEM: 'item',
    QTY: 'quantity',
    RATE: 'rate',
    UNITS: 'units',
    PRICE_LEVEL: 'price',
    ORIGEN: 'custbody_zrmt_origen',
    FAMILIA_DESCUENTO: 'custcol_zrmt_so_familia_dcto'
  };

  // ==========================
  //  HELPERS GENERALES
  // ==========================
  const success = (data) => ({ success: true, data });
  const err = (message, details, code = 400) => ({
    success: false,
    code,
    message,
    ...(details && { errors: Array.isArray(details) ? details : [details] })
  });

  const asObj = (r) => (typeof r === 'string' ? JSON.parse(r) : r);
  const j = (x) => { try { return JSON.stringify(x); } catch { return String(x); } };
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const numOrNull = (v) => (v==null||v==='') ? null : (isFinite(Number(v)) ? Number(v) : null);

  function checkDuplicate(extId, searchType) {
    const r = search.create({
      type: searchType,
      filters: [['externalid','is', String(extId)]],
      columns: ['internalid']
    }).run().getRange({start:0,end:1});
    return r && r.length ? +r[0].getValue('internalid') : null;
  }

  function findCustomerId(ref) {
    if (!ref) return null;

    const r = search.create({
      type: search.Type.CUSTOMER,
      filters: [['formulatext: {entityid}', 'is', ref]],
      columns: ['internalid']
    }).run().getRange({start: 0, end: 1});

    if (r && r.length) return +r[0].getValue('internalid');

    return null;
  }

  // Helper: Obtener datos del cliente, validar direcciones en una sola carga
  function getCustomerData(customerId, billingAddress, shippingAddress) {
    if (!customerId) return {};

    const customerRecord = record.load({type: 'customer', id: customerId, isDynamic: false});
    const subsidiary = customerRecord.getValue({fieldId: 'subsidiary'});

    const lineCount = customerRecord.getLineCount({ sublistId: 'addressbook' });
    const validIds = new Set();
    let sucursal = null;

    const billingFlagMap = {};

    for (let i = 0; i < lineCount; i++) {
      const idAddress = customerRecord.getSublistValue({sublistId: 'addressbook', fieldId: 'internalid', line: i});
      validIds.add(String(idAddress));

      const addressRecord = customerRecord.getSublistSubrecord({
        sublistId: 'addressbook',
        fieldId: 'addressbookaddress',
        line: i
      });

      const esFacturacion = customerRecord.getSublistValue({
        sublistId: 'addressbook',
        fieldId: 'defaultbilling',
        line: i
      });
      billingFlagMap[String(idAddress)] = (esFacturacion === true || esFacturacion === 'T');

      if (shippingAddress && idAddress == shippingAddress) {
        sucursal = addressRecord.getValue({fieldId: 'custrecordzermat_ubicacion'});
      }
    }

    const addressErrors = [];
    if (billingAddress && !validIds.has(String(billingAddress))) {
      addressErrors.push(`ID_DIRECCION_FACTURACION ${billingAddress} no pertenece al cliente`);
    } else if (billingAddress && !billingFlagMap[String(billingAddress)]) {
      addressErrors.push(`ID_DIRECCION_FACTURACION ${billingAddress} no es una dirección de facturación`);
    }
    if (shippingAddress && !validIds.has(String(shippingAddress))) {
      addressErrors.push(`ID_DIRECCION_ENVIO ${shippingAddress} no pertenece al cliente`);
    }

    return { subsidiary, sucursal, addressErrors };
  }

  function findItemId(ref) {
    if (!ref) return null;

    const r = search.create({
      type: search.Type.ITEM,
      filters: [['formulatext: {itemid}', 'is', ref]],
      columns: ['internalid']
    }).run().getRange({start:0,end:1});
    if (r && r.length) return +r[0].getValue('internalid');

    return null;
  }

  // ==========================
  //  LOTES
  // ==========================
  function getItemsWithLots(itemIds) {
    const result = new Set();

    search.create({
      type: search.Type.ITEM,
      filters: [['internalid', 'anyof', itemIds]],
      columns: ['internalid', 'islotitem']
    }).run().getRange({ start: 0, end: 1000 }).forEach(r => {
      const islotitem = r.getValue('islotitem');
      if (islotitem === 'T' || islotitem === true) {
        result.add(String(r.getValue('internalid')));
      }
    });

    return result;
  }

  function getLotsByItem(itemQtyList, location) {
    const needed = {};
    for (const { item, qty } of itemQtyList) {
      needed[item] = (needed[item] || 0) + qty;
    }

    const itemIds = Object.keys(needed);
    const result = {};

    search.create({
      type: 'inventorynumber',
      filters: [
        ['item', 'anyof', itemIds], 'AND',
        ['location', 'anyof', location], 'AND',
        ['quantityavailable', 'greaterthan', 0]
      ],
      columns: [
        'item',
        'inventorynumber',
        'quantityavailable',
        search.createColumn({ name: 'expirationdate', sort: search.Sort.ASC })
      ]
    }).run().getRange({ start: 0, end: 1000 }).forEach(r => {
      const item = r.getValue('item');
      if (!needed[item]) return;

      const cantidad = Math.min(Number(r.getValue('quantityavailable')), needed[item]);
      if (cantidad <= 0) return;

      result[item] = result[item] || [];
      result[item].push({
        id: r.id,
        cantidad
      });

      needed[item] -= cantidad;
    });

    return result;
  }

  function mapHeader(req, so, warnings) {
    for (const m of MAP.header) {
      const key = m.zermat;
      const fieldId = m.id;
      if (!key || !fieldId) continue;
      if (req[key] == null || req[key] === '') continue;

      if (fieldId === F.LOCATION || fieldId === F.SUBSIDIARY || fieldId === F.CURRENCY || fieldId === F.CLASS || fieldId === F.DEPT) {
        const v = numOrNull(req[key]);
        if (v != null) so.setValue({ fieldId, value: v });
        else warnings.push(`Valor no numérico para ${key} -> ${j(req[key])}`);
        continue;
      }
      if (fieldId === F.MEMO) {
        so.setValue({ fieldId, value: String(req[key]).slice(0,250) });
        continue;
      }

      if (fieldId === F.ORIGEN) {
        so.setText({ fieldId, text: req[key] });
        continue;
      }

      if (fieldId === F.BILLADDRLIST || fieldId === F.SHIPADDRLIST) {
        const v = numOrNull(req[key]);
        if (v != null) so.setValue({ fieldId, value: v });
        else warnings.push(`Dirección inválida para ${key} -> ${j(req[key])}`);
        continue;
      }

      try {
        so.setValue({ fieldId, value: req[key] });
      } catch(e) {
        warnings.push(`No se pudo asignar encabezado ${key} -> ${fieldId}: ${e && e.message || e}`);
      }
    }
  }

  function validateItemPriceLevels(itemPriceLevelList) {
    if (!itemPriceLevelList || itemPriceLevelList.length === 0) return [];

    const items = [...new Set(itemPriceLevelList.map(x => String(x.item)))];
    const priceLevelIds = [...new Set(itemPriceLevelList.map(x => String(x.priceLevel)))];

    const validPairs = new Set();

    search.create({
      type: 'pricing',
      filters: [
        ['item', 'anyof', items],
        'AND',
        ['pricelevel', 'anyof', priceLevelIds]
      ],
      columns: ['item', 'pricelevel']
    }).run().getRange({ start: 0, end: 1000 }).forEach(r => {
      const internalId = r.getValue('item');
      const priceLevel = r.getValue('pricelevel');
      validPairs.add(`${internalId}_${priceLevel}`);
    });

    const errors = [];
    for (const { item, priceLevel, lineNumber } of itemPriceLevelList) {
      if (!validPairs.has(`${item}_${priceLevel}`)) {
        errors.push(`Línea ${lineNumber}: no tiene la lista de precio ${priceLevel}`);
      }
    }

    return errors;
  }

  function mapLines(req, so, warnings, transactionType) {
    const items = Array.isArray(req.items) ? req.items : [];
    let i = 0, valid = 0;

    const itemKey   = 'ID_ARTICULO';
    const qtyKey    = 'CANTIDAD_PEDIDA';
    const detailKey = 'DETALLE_INVENTARIO';

    const isCreditmemo = transactionType === 'creditmemo';
    const isInvoice    = transactionType === 'invoice';

    // VALIDACIÓN PREVIA: Buscar todos los items UNA SOLA VEZ y validar cantidades
    const itemCache = [];
    const itemErrors = [];
    const qtyErrors = [];
    const priceErrors = [];

    for (let idx = 0; idx < items.length; idx++) {
      const ln = items[idx];
      const itemId = findItemId(ln[itemKey]);

      if (!itemId) {
        itemErrors.push(`Línea ${idx + 1}: Ítem no encontrado: ${j(ln[itemKey])}`);
      }

      if (numOrNull(ln[qtyKey]) == null) {
        qtyErrors.push(`Línea ${idx + 1}: Cantidad faltante o inválida: ${j(ln[qtyKey])}`);
      }

      const _precio = numOrNull(ln['PRECIO']);
      const _lista  = numOrNull(ln['ID_LISTA_PRECIO']);
      if ((_precio == null || _precio <= 0) && (_lista == null || _lista <= 0)) {
        priceErrors.push(`Línea ${idx + 1}: ítem ${ln['ID_ARTICULO']}: Debe enviar PRECIO mayor a 0 o ID_LISTA_PRECIO válido`);
      }

      itemCache.push(itemId);
    }

    // Recopilar pares item+priceLevel para validar en una sola búsqueda
    const itemPriceLevelList = [];
    for (let idx = 0; idx < items.length; idx++) {
      const ln = items[idx];
      const item = itemCache[idx];
      const priceLevel = numOrNull(ln['ID_LISTA_PRECIO']);
      if (item && priceLevel && priceLevel > 0) {
        itemPriceLevelList.push({ item, priceLevel, lineNumber: idx + 1 });
      }
    }
    const priceLevelErrors = validateItemPriceLevels(itemPriceLevelList);

    if (itemErrors.length > 0) throw new Error(`Items no encontrados: ${itemErrors.join(', ')}`);
    if (qtyErrors.length > 0)  throw new Error(`Cantidades inválidas: ${qtyErrors.join(', ')}`);
    if (priceErrors.length > 0) throw new Error(`Errores de precio: ${priceErrors.join(', ')}`);
    if (priceLevelErrors.length > 0) throw new Error(`Listas de precio inválidas: ${priceLevelErrors.join(', ')}`);

    // PRE-CARGAR LOTES: solo para invoice
    // Sales Order no asigna detalle de inventario (el fulfillment se hace en un paso separado)
    const location = so.getValue({ fieldId: 'location' });
    let lotsMap = {};

    if (isInvoice) {
      const itemIds = [...new Set(itemCache.filter(Boolean).map(String))];
      const lotItems = getItemsWithLots(itemIds);

      const itemQtyList = items
          .map((ln, idx) => ({ item: itemCache[idx], qty: numOrNull(ln[qtyKey]) || 0 }))
          .filter(x => lotItems.has(String(x.item)));

      lotsMap = itemQtyList.length && location ? getLotsByItem(itemQtyList, location) : {};
    }

    for (let idx = 0; idx < items.length; idx++) {
      const ln = items[idx];
      const itemId = itemCache[idx];

      const qty = numOrNull(ln[qtyKey]);
      if (qty == null) {
        warnings.push(`Falta cantidad para item ${itemId}`);
        continue;
      }

      so.setSublistValue({ sublistId:'item', fieldId:F.ITEM, line:i, value:itemId });
      so.setSublistValue({ sublistId:'item', fieldId:F.QTY,  line:i, value:qty });

      if (isCreditmemo) {
        if (ln[detailKey] && Array.isArray(ln[detailKey])) {
          try {
            const invDetail = so.getSublistSubrecord({ sublistId: 'item', fieldId: 'inventorydetail', line: i });
            ln[detailKey].forEach((det, assignmentLine) => {
              if (!det.LOTE || det.CANTIDAD == null) return;
              invDetail.setSublistValue({ sublistId: 'inventoryassignment', fieldId: 'receiptinventorynumber', line: assignmentLine, value: det.LOTE });
              invDetail.setSublistValue({ sublistId: 'inventoryassignment', fieldId: 'quantity',               line: assignmentLine, value: numOrNull(det.CANTIDAD) });
            });
          } catch(e) {
            warnings.push(`No se pudo asignar lotes en línea ${i+1}: ${e && e.message || e}`);
          }
        }
      } else {
        if (lotsMap[itemId]) {
          try {
            const invDetail = so.getSublistSubrecord({ sublistId: 'item', fieldId: 'inventorydetail', line: i });
            let assignmentLine = 0;
            let lot;
            while ((lot = lotsMap[itemId].shift()) && lot.cantidad > 0) {
              invDetail.setSublistValue({ sublistId: 'inventoryassignment', fieldId: 'issueinventorynumber', line: assignmentLine, value: lot.id });
              invDetail.setSublistValue({ sublistId: 'inventoryassignment', fieldId: 'quantity',             line: assignmentLine, value: lot.cantidad });
              assignmentLine++;
            }
          } catch(e) {
            log.error('LOTS_DEBUG_ERROR', { linea: i+1, error: e.message });
            warnings.push(`No se pudo asignar lotes en línea ${i+1}: ${e && e.message || e}`);
          }
        }
      }

      const tienePrecio = ln['PRECIO'] != null && ln['PRECIO'] !== '' && Number(ln['PRECIO']) > 0;
      const tieneLista  = ln['ID_LISTA_PRECIO'] != null && ln['ID_LISTA_PRECIO'] !== '' && Number(ln['ID_LISTA_PRECIO']) > 0;

      if (tienePrecio) {
        // Tiene precio válido — asignar Personalizado y dejar que MAP.line asigne el rate
        so.setSublistValue({ sublistId:'item', fieldId: 'price', line:i, value: -1 });
      }
      // Si solo tiene lista de precios, se respeta sin tocar pricelevel ni rate

      for (const m of MAP.line) {
        const key = m.zermat;
        const fieldId = m.id;
        if (!key || !fieldId) continue;
        const up = (key || '').toUpperCase();
        if (up === 'ID_ARTICULO' || up === 'CANTIDAD_PEDIDA') continue;

        if (up === 'ID_LISTA_PRECIO' && (tienePrecio || !tieneLista)) continue;
        if (up === 'PRECIO' && !tienePrecio) continue;

        if (ln[key] == null || ln[key] === '') continue;

        try {
          let val = ln[key];
          if (fieldId === F.UNITS || fieldId === F.PRICE_LEVEL || fieldId === F.RATE) val = numOrNull(val);
          if (fieldId === F.FAMILIA_DESCUENTO) {
            so.setSublistText({ sublistId:'item', fieldId, line:i, text: val });
            continue;
          }
          if (val !== null) so.setSublistValue({ sublistId:'item', fieldId, line:i, value: val });
        } catch(e) {
          warnings.push(`No se pudo asignar línea ${key} -> ${fieldId} en línea ${i+1}: ${e && e.message || e}`);
        }
      }

      i++; valid++;
    }
    return valid;
  }

  // ==========================
  //  FIX: Helper setInventoryDetail corregido
  // ==========================
  function setInventoryDetail(transactionRecord, sublistId, line, detailArray, transactionType) {
    if (!Array.isArray(detailArray) || detailArray.length === 0) return;

    try {
      const inventoryDetail = transactionRecord.getSublistSubrecord({
        sublistId: sublistId,
        fieldId: 'inventorydetail',
        line: line
      });

      const isReceipt = transactionType === 'creditmemo';

      for (let i = 0; i < detailArray.length; i++) {
        const detail = detailArray[i];
        if (detail.CANTIDAD == null) continue;

        const qty = numOrNull(detail.CANTIDAD);

        if (detail.LOTE) {
          if (isReceipt || qty > 0) {
            inventoryDetail.setSublistValue({
              sublistId: 'inventoryassignment',
              fieldId: 'receiptinventorynumber',
              line: i,
              value: detail.LOTE
            });
          } else {
            inventoryDetail.setSublistText({
              sublistId: 'inventoryassignment',
              fieldId: 'issueinventorynumber',
              line: i,
              text: detail.LOTE
            });
          }
        }

        if (detail.BIN) {
          inventoryDetail.setSublistText({
            sublistId: 'inventoryassignment',
            fieldId: 'binnumber',
            line: i,
            text: detail.BIN
          });
        }

        if (detail.TO_BIN) {
          inventoryDetail.setSublistText({
            sublistId: 'inventoryassignment',
            fieldId: 'tobinnumber',
            line: i,
            text: detail.TO_BIN
          });
        }

        inventoryDetail.setSublistValue({
          sublistId: 'inventoryassignment',
          fieldId: 'quantity',
          line: i,
          value: Math.abs(qty)
        });
      }

    } catch (e) {
      throw new Error(`Error al configurar inventory detail en línea ${line + 1}: ${e.message}`);
    }
  }

  // ==========================
  //  GET - CONSULTAS
  // ==========================

  function getPrices(params) {
    try {
      const pricelevel = params?.pricelevel || params?.priceLevel;

      if (!pricelevel) {
        return err('pricelevel es requerido', {
          ejemplo: '?endpoint=prices&pricelevel=2'
        });
      }

      const prices = [];

      const filters = [['pricelevel', 'anyof', pricelevel]];

      if (params.itemid) {
        const itemId = findItemId(params.itemid);
        if (itemId) {
          filters.push('AND', ['item', 'anyof', itemId]);
        }
      }

      const priceSearch = search.create({
        type: 'pricing',
        filters: filters,
        columns: [
          search.createColumn({ name: 'item' }),
          search.createColumn({ name: 'saleunit' }),
          search.createColumn({ name: 'currency' }),
          search.createColumn({ name: 'unitprice' })
        ]
      });

      const pagedData = priceSearch.runPaged({ pageSize: 1000 });

      pagedData.pageRanges.forEach(pageRange => {
        const page = pagedData.fetch({ index: pageRange.index });
        page.data.forEach(r => {
          prices.push({
            itemId: r.getValue('item'),
            itemName: r.getText('item'),
            unidadVenta: r.getText('saleunit'),
            moneda: r.getText('currency'),
            precioUnitario: r.getValue('unitprice') ? parseFloat(r.getValue('unitprice')) : 0
          });
        });
      });

      return success(prices);

    } catch (e) {
      log.error('GET_PRICES_ERROR', e);
      return err('Error en consulta de precios', e.message, 500);
    }
  }

  function listCustomers(params) {
    try {
      const customers = [];

      const filters = [['isinactive', 'is', 'F']];

      if (params.subsidiary) {
        filters.push('AND', ['subsidiary', 'anyof', params.subsidiary]);
      }

      const customerSearch = search.create({
        type: search.Type.CUSTOMER,
        filters: filters,
        columns: [
          'internalid',
          'entityid',
          'companyname',
          'firstname',
          'lastname',
          'isperson',
          'email',
          'phone',
          'subsidiary'
        ]
      });

      const pagedData = customerSearch.runPaged({ pageSize: 1000 });

      pagedData.pageRanges.forEach(pageRange => {
        const page = pagedData.fetch({ index: pageRange.index });
        page.data.forEach(r => {
          const isPerson = r.getValue('isperson');
          const companyName = r.getValue('companyname');
          const firstName = r.getValue('firstname');
          const lastName = r.getValue('lastname');

          let nombre = '';
          if (isPerson === 'T' || isPerson === true) {
            nombre = `${firstName || ''} ${lastName || ''}`.trim();
          } else {
            nombre = companyName || '';
          }

          customers.push({
            internalId: r.getValue('internalid'),
            entityId: r.getValue('entityid'),
            nombre: nombre,
            email: r.getValue('email') || '',
            telefono: r.getValue('phone') || '',
            subsidiaria: r.getValue('subsidiary') || ''
          });
        });
      });

      return success(customers);

    } catch (e) {
      log.error('LIST_CUSTOMERS_ERROR', e);
      return err('Error al listar clientes', e.message, 500);
    }
  }

  function getCustomer(params) {
    try {
      const entityId = params?.entityid || params?.entityId;

      if (!entityId) {
        return err('entityid es requerido', {
          ejemplo: '?endpoint=customers&entityid=CUST-001'
        });
      }

      const searchResult = search.create({
        type: search.Type.CUSTOMER,
        filters: [['entityid', 'is', entityId]],
        columns: ['internalid']
      }).run().getRange({ start: 0, end: 1 });

      if (!searchResult || searchResult.length === 0) {
        return err('Cliente no encontrado', { entityid: entityId }, 404);
      }

      const internalId = searchResult[0].getValue('internalid');

      const customer = record.load({
        type: record.Type.CUSTOMER,
        id: internalId,
        isDynamic: false
      });

      const priceLevels = getPriceLevelsForCustomer(customer);
      const relatedItems = getRelatedItemsFromCustomer(customer);
      const billingAddresses = getBillingAddresses(customer);
      const shippingAddresses = getShippingAddresses(customer);

      const result = {
        internalId: internalId,
        listasPrecio: priceLevels,
        articulosRelacionados: relatedItems,
        direccionesFacturacion: billingAddresses,
        direccionesEnvio: shippingAddresses
      };

      return success(result);

    } catch (e) {
      log.error('GET_CUSTOMER_ERROR', e);
      return err('Error en consulta de cliente', e.message, 500);
    }
  }

  function getPriceLevelsForCustomer(customerRecord) {
    try {
      const priceLevels = [];
      const addedPriceLevels = new Set();

      const lineCount = customerRecord.getLineCount({ sublistId: 'itempricing' });

      for (let i = 0; i < lineCount; i++) {
        const priceLevel = customerRecord.getSublistValue({
          sublistId: 'itempricing',
          fieldId: 'level',
          line: i
        });

        if (priceLevel && !addedPriceLevels.has(String(priceLevel))) {
          addedPriceLevels.add(String(priceLevel));

          const priceFields = search.lookupFields({
            type: search.Type.PRICE_LEVEL,
            id: priceLevel,
            columns: ['name']
          });

          priceLevels.push({
            id: priceLevel,
            nombre: priceFields.name || ''
          });
        }
      }

      return priceLevels;

    } catch (e) {
      log.error('GET_PRICE_LEVELS_ERROR', e);
      return [];
    }
  }

  function getRelatedItemsFromCustomer(customerRecord) {
    try {
      const items = [];
      const addedItems = new Set();

      const lineCount = customerRecord.getLineCount({ sublistId: 'itempricing' });

      for (let i = 0; i < lineCount; i++) {
        const itemId = customerRecord.getSublistValue({
          sublistId: 'itempricing',
          fieldId: 'item',
          line: i
        });

        const pricelevel = customerRecord.getSublistValue({
          sublistId: 'itempricing',
          fieldId: 'level',
          line: i
        });

        if (itemId && !addedItems.has(String(itemId))) {
          addedItems.add(String(itemId));
          items.push({id: itemId, pricelevel});
        }
      }

      return items;

    } catch (e) {
      log.error('GET_RELATED_ITEMS_ERROR', e);
      return [];
    }
  }

  function getBillingAddresses(customerRecord) {
    try {
      const addresses = [];
      const lineCount = customerRecord.getLineCount({ sublistId: 'addressbook' });

      for (let i = 0; i < lineCount; i++) {
        const addressRecord = customerRecord.getSublistSubrecord({
          sublistId: 'addressbook',
          fieldId: 'addressbookaddress',
          line: i
        });

        const sucursal = addressRecord.getValue({ fieldId: 'custrecordzermat_ubicacion' });
        const sistemaComercial = addressRecord.getValue({ fieldId: 'custrecord_dir_sist_comercial' });
        const etiqueta = addressRecord.getValue({ fieldId: 'custrecord_dir_etiqueta' });
        const esFacturacion = addressRecord.getValue({ fieldId: 'custrecord4' });

        log.audit('GET_BILLING_ADDRESSES', {sucursal, esFacturacion});

        if (esFacturacion === true || esFacturacion === 'T') {
          const addressId = customerRecord.getSublistValue({
            sublistId: 'addressbook',
            fieldId: 'internalid',
            line: i
          });

          if (addressId) {
            addresses.push({addressId, sucursal, sistemaComercial, etiqueta});
          }
        }
      }

      return addresses;

    } catch (e) {
      log.error('GET_BILLING_ADDRESSES_ERROR', e);
      return [];
    }
  }

  function getShippingAddresses(customerRecord) {
    try {
      const addresses = [];
      const lineCount = customerRecord.getLineCount({ sublistId: 'addressbook' });

      for (let i = 0; i < lineCount; i++) {
        const addressRecord = customerRecord.getSublistSubrecord({
          sublistId: 'addressbook',
          fieldId: 'addressbookaddress',
          line: i
        });

        const sucursal = addressRecord.getValue({ fieldId: 'custrecordzermat_ubicacion' });
        const sistemaComercial = addressRecord.getValue({ fieldId: 'custrecord_dir_sist_comercial' });
        const etiqueta = addressRecord.getValue({ fieldId: 'custrecord_dir_etiqueta' });
        const esFacturacion = addressRecord.getValue({ fieldId: 'custrecord4' });

        log.audit('GET_SHIPPING_ADDRESSES', {sucursal, esFacturacion});

        if (esFacturacion === false || esFacturacion === 'F') {
          const addressId = customerRecord.getSublistValue({
            sublistId: 'addressbook',
            fieldId: 'internalid',
            line: i
          });

          if (addressId) {
            addresses.push({addressId, sucursal, sistemaComercial, etiqueta});
          }
        }
      }

      return addresses;

    } catch (e) {
      log.error('GET_SHIPPING_ADDRESSES_ERROR', e);
      return [];
    }
  }

  function getItem(params) {
    try {
      const itemId = params?.itemid || params?.itemId;

      if (!itemId) {
        return err('itemid es requerido', {
          ejemplo: '?endpoint=items&itemid=PROD-001'
        });
      }

      const searchResult = search.create({
        type: search.Type.ITEM,
        filters: [['itemid', 'is', itemId]],
        columns: ['internalid', 'type']
      }).run().getRange({ start: 0, end: 1 });

      if (!searchResult || searchResult.length === 0) {
        return err('Item no encontrado', { itemid: itemId }, 404);
      }

      const internalId = searchResult[0].getValue('internalid');
      const priceLevels = getPriceLevelsForItem(internalId);

      const result = {
        internalId: internalId,
        listasPrecio: priceLevels
      };

      return success(result);

    } catch (e) {
      log.error('GET_ITEM_ERROR', e);
      return err('Error en consulta de item', e.message, 500);
    }
  }

  function getPriceLevelsForItem(itemId) {
    try {
      const priceLevels = [];
      const priceMap = {};

      search.create({
        type: search.Type.ITEM,
        filters: [
          ['internalid', 'anyof', itemId]
        ],
        columns: [
          { name: 'pricelevel', join: 'pricing' },
          { name: 'unitprice', join: 'pricing' },
          { name: 'currency', join: 'pricing' }
        ]
      }).run().each(r => {
        const priceLevel = r.getValue({ name: 'pricelevel', join: 'pricing' });
        const unitPrice = r.getValue({ name: 'unitprice', join: 'pricing' });
        const currencyCode = r.getText({ name: 'currency', join: 'pricing' });

        if (priceLevel && !priceMap[priceLevel]) {
          priceMap[priceLevel] = true;

          let priceLevelName = '';
          try {
            const plFields = search.lookupFields({
              type: search.Type.PRICE_LEVEL,
              id: priceLevel,
              columns: ['name']
            });
            priceLevelName = plFields.name || '';
          } catch(e) {
            log.error('GET_PRICE_LEVEL_NAME_ERROR', { priceLevel, error: e });
          }

          priceLevels.push({
            id: priceLevel,
            nombre: priceLevelName,
            precio: unitPrice ? parseFloat(unitPrice) : 0,
            moneda: currencyCode || ''
          });
        }

        return true;
      });

      return priceLevels;

    } catch (e) {
      log.error('GET_ITEM_PRICE_LEVELS_ERROR', e);
      return [];
    }
  }

  // ==========================
  //  POST - CREACIÓN DE DOCUMENTOS DE VENTA
  // ==========================

  function createSalesTransaction(request, transactionType) {
    const req = asObj(request);
    const errors = [];
    const warnings = [];

    const typeMap = {
      'salesorder': { record: record.Type.SALES_ORDER, search: search.Type.SALES_ORDER },
      'invoice': { record: record.Type.INVOICE, search: search.Type.INVOICE },
      'creditmemo': { record: record.Type.CREDIT_MEMO, search: search.Type.CREDIT_MEMO }
    };

    const types = typeMap[transactionType];
    if (!types) return err('Tipo de transacción no soportado', { transactionType });

    const extKey = 'ID_PEDIDO';
    const cliKey = 'ID_CLIENTE';
    const subKey = 'SUBSIDIARIA';

    if (!req?.[extKey]) errors.push('ID_PEDIDO es requerido');
    const customerId = findCustomerId(req?.[cliKey]);
    if (!customerId) errors.push('ID_CLIENTE inválido o no encontrado');
    if (req?.[subKey] == null) errors.push('SUBSIDIARIA es requerido');

    if (!Array.isArray(req?.items) || req.items.length === 0)
      errors.push('Debe enviar al menos una línea en items');

    const dupId = req?.[extKey] ? checkDuplicate(req[extKey], types.search) : null;
    if (dupId) errors.push(`Documento duplicado: ID_PEDIDO ya existe (internalid ${dupId})`);

    if (errors.length) return err('Errores de validación', errors);

    try {
      const trans = record.create({
        type: types.record,
        isDynamic: false,
      });

      const customerData = getCustomerData(customerId, req.ID_DIRECCION_FACTURACION, req.ID_DIRECCION_ENVIO);
      const customerSubs = customerData.subsidiary;
      if (!customerSubs) {
        return err('No se pudo determinar la subsidiaria del cliente', { customerId });
      }

      if (+req[subKey] !== +customerSubs) {
        return err(`Subsidiaria del cliente (${customerSubs}) no coincide con enviada (${req[subKey]})`);
      }

      if (customerData.addressErrors && customerData.addressErrors.length) {
        return err('Errores de validación de direcciones', customerData.addressErrors);
      }

      try { trans.setValue({ fieldId: 'entity', value: customerId }); } catch(_){}
      try { trans.setValue({ fieldId: 'custbody_zrmt_fecha_interfaz', value: new Date() }); } catch(_){}
      try { trans.setValue({ fieldId: 'custbody_zrmt_creado_webservice', value: true }); } catch(_){}

      if (req.CONSIGNACION == 2 && customerData.sucursal) {
        trans.setValue({ fieldId: 'custbody_zrmt_consignacion_destino', value: customerData.sucursal });
      }

      trans.setValue({ fieldId: F.EXTERNAL_ID, value: String(req[extKey]) });

      mapHeader(req, trans, warnings);
      const validLines = mapLines(req, trans, warnings, transactionType);
      if (validLines === 0) return err('Ninguna línea fue válida', warnings);

      const id = trans.save({ enableSourcing:true, ignoreMandatoryFields:false });
      const tranId = search.lookupFields({
        type: types.search, id, columns: ['tranid']
      }).tranid;

      return {
        success: true,
        id,
        tranId,
        documentType: transactionType,
        ...(warnings.length && { warnings })
      };
    } catch (e) {
      log.error(`POST_${transactionType.toUpperCase()}_ERROR`, e);
      return err(e.message || 'Error inesperado', null, 500);
    }
  }

  // ==========================
  //  POST - TRANSACCIONES DE INVENTARIO
  // ==========================

  function createInventoryAdjustment(request) {
    const req = asObj(request);
    const errors = [];
    const warnings = [];

    const extKey = 'ID_AJUSTE';
    const subsidiaryKey = 'SUBSIDIARIA';
    const locKey = 'UBICACION';
    const motiveKey = 'MOTIVO';

    if (!req?.[extKey]) errors.push('ID_AJUSTE es requerido');
    if (!req?.[locKey]) errors.push('UBICACION es requerida');
    if (!req?.[motiveKey]) errors.push('MOTIVO es requerido');

    if (!Array.isArray(req?.items) || req.items.length === 0) {
      errors.push('Debe enviar al menos una línea en items');
    }

    const dupId = req?.[extKey] ? checkDuplicate(req[extKey], search.Type.INVENTORY_ADJUSTMENT) : null;
    if (dupId) errors.push(`Ajuste duplicado: ID_AJUSTE ya existe (internalid ${dupId})`);

    if (errors.length) return err('Errores de validación', errors);

    try {
      const subsidiaryId = req[subsidiaryKey];

      const ia = record.create({
        type: record.Type.INVENTORY_ADJUSTMENT,
        isDynamic: false
      });

      ia.setValue({ fieldId: F.EXTERNAL_ID, value: String(req[extKey]) });
      ia.setValue({ fieldId: F.SUBSIDIARY, value: subsidiaryId });
      ia.setValue({ fieldId: 'memo', value: (req['memo'] || '') });
      ia.setValue({ fieldId: 'adjlocation', value: req[locKey] });
      ia.setValue({ fieldId: 'custbody_atlas_inv_adj_reason', value: req[motiveKey] });

      const itemKey = 'ID_ARTICULO';
      const qtyKey = 'CANTIDAD';
      const detailKey = 'DETALLE_INVENTARIO';

      let lineIndex = 0;
      let validLines = 0;

      for (const ln of req.items) {
        const itemId = findItemId(ln[itemKey]);
        if (!itemId) {
          warnings.push(`Ítem no encontrado: ${j(ln[itemKey])}`);
          continue;
        }

        const qty = numOrNull(ln[qtyKey]);
        if (qty == null) {
          warnings.push(`Cantidad inválida para item ${itemId}: ${ln[qtyKey]}`);
          continue;
        }

        ia.setSublistValue({
          sublistId: 'inventory',
          fieldId: 'item',
          line: lineIndex,
          value: itemId
        });

        ia.setSublistValue({
          sublistId: 'inventory',
          fieldId: 'adjustqtyby',
          line: lineIndex,
          value: qty
        });

        ia.setSublistValue({
          sublistId: 'inventory',
          fieldId: 'location',
          line: lineIndex,
          value: req[locKey]
        });

        if (ln[detailKey] && Array.isArray(ln[detailKey]) && ln[detailKey].length > 0) {
          try {
            setInventoryDetail(ia, 'inventory', lineIndex, ln[detailKey], 'inventoryadjustment');
          } catch(e) {
            warnings.push(`No se pudo asignar inventory detail en línea ${lineIndex + 1}: ${e.message}`);
          }
        }

        lineIndex++;
        validLines++;
      }

      if (validLines === 0) {
        return err('Ninguna línea fue válida', warnings);
      }

      const id = ia.save({
        enableSourcing: true,
        ignoreMandatoryFields: false
      });

      const tranId = search.lookupFields({
        type: search.Type.INVENTORY_ADJUSTMENT,
        id,
        columns: ['tranid']
      }).tranid;

      return {
        success: true,
        id,
        tranId,
        documentType: 'inventoryadjustment',
        lineasProcesadas: validLines,
        ...(warnings.length && { warnings })
      };

    } catch (e) {
      log.error('POST_INVENTORY_ADJUSTMENT_ERROR', e);
      return err(e.message || 'Error inesperado al crear ajuste de inventario', null, 500);
    }
  }

  function createInventoryTransfer(request) {
    const req = asObj(request);
    const errors = [];
    const warnings = [];

    const extKey = 'ID_TRASLADO';
    const subsidiaryKey = 'SUBSIDIARIA';
    const locOriginKey = 'UBICACION_ORIGEN';
    const locDestKey = 'UBICACION_DESTINO';

    if (!req?.[extKey]) errors.push('ID_TRASLADO es requerido');
    if (!req?.[locOriginKey]) errors.push('UBICACION_ORIGEN es requerida');
    if (!req?.[locDestKey]) errors.push('UBICACION_DESTINO es requerida');

    if (!Array.isArray(req?.items) || req.items.length === 0) {
      errors.push('Debe enviar al menos una línea en items');
    }

    if (req?.[locOriginKey] && req?.[locDestKey] && req[locOriginKey] === req[locDestKey]) {
      errors.push('UBICACION_ORIGEN y UBICACION_DESTINO deben ser diferentes');
    }

    const dupId = req?.[extKey] ? checkDuplicate(req[extKey], search.Type.INVENTORY_TRANSFER) : null;
    if (dupId) errors.push(`Traslado duplicado: ID_TRASLADO ya existe (internalid ${dupId})`);

    if (errors.length) return err('Errores de validación', errors);

    try {
      const subsidiaryId = req[subsidiaryKey];

      const it = record.create({
        type: record.Type.INVENTORY_TRANSFER,
        isDynamic: false
      });

      it.setValue({ fieldId: F.EXTERNAL_ID, value: String(req[extKey]) });
      it.setValue({ fieldId: F.SUBSIDIARY, value: subsidiaryId });
      it.setValue({ fieldId: F.LOCATION, value: req[locOriginKey] });
      it.setValue({ fieldId: 'memo', value: (req['memo'] || '') });
      it.setValue({ fieldId: 'transferlocation', value: req[locDestKey] });

      const itemKey = 'ID_ARTICULO';
      const qtyKey = 'CANTIDAD';
      const detailKey = 'DETALLE_INVENTARIO';

      let lineIndex = 0;
      let validLines = 0;

      for (const ln of req.items) {
        const itemId = findItemId(ln[itemKey]);
        if (!itemId) {
          warnings.push(`Ítem no encontrado: ${j(ln[itemKey])}`);
          continue;
        }

        const qty = numOrNull(ln[qtyKey]);
        if (qty == null || qty <= 0) {
          warnings.push(`Cantidad inválida para item ${itemId}: ${ln[qtyKey]}`);
          continue;
        }

        it.setSublistValue({
          sublistId: 'inventory',
          fieldId: 'item',
          line: lineIndex,
          value: itemId
        });

        it.setSublistValue({
          sublistId: 'inventory',
          fieldId: 'adjustqtyby',
          line: lineIndex,
          value: qty
        });

        if (ln[detailKey] && Array.isArray(ln[detailKey]) && ln[detailKey].length > 0) {
          try {
            setInventoryDetail(it, 'inventory', lineIndex, ln[detailKey], 'inventorytransfer');
          } catch(e) {
            warnings.push(`No se pudo asignar inventory detail en línea ${lineIndex + 1}: ${e.message}`);
          }
        }

        lineIndex++;
        validLines++;
      }

      if (validLines === 0) {
        return err('Ninguna línea fue válida', warnings);
      }

      const id = it.save({
        enableSourcing: true,
        ignoreMandatoryFields: false
      });

      const tranId = search.lookupFields({
        type: search.Type.INVENTORY_TRANSFER,
        id,
        columns: ['tranid']
      }).tranid;

      return {
        success: true,
        id,
        tranId,
        documentType: 'inventorytransfer',
        lineasProcesadas: validLines,
        ...(warnings.length && { warnings })
      };

    } catch (e) {
      log.error('POST_INVENTORY_TRANSFER_ERROR', e);
      return err(e.message || 'Error inesperado al crear traslado', null, 500);
    }
  }

  function getSubsidiaryFromLocation(locationId) {
    if (!locationId) return null;

    try {
      const searchResult = search.create({
        type: search.Type.LOCATION,
        filters: [['internalid', 'anyof', locationId]],
        columns: ['subsidiary']
      }).run().getRange({ start: 0, end: 1 });

      if (searchResult && searchResult.length > 0) {
        const subsidiaryId = searchResult[0].getValue('subsidiary');
        if (subsidiaryId) {
          return +subsidiaryId;
        }
      }

      return null;
    } catch (e) {
      log.error('GET_SUBSIDIARY_FROM_LOCATION_ERROR', { locationId, error: e });
      return null;
    }
  }

  function createTransferOrder(request) {
    const req = asObj(request);
    const errors = [];
    const warnings = [];

    const extKey = 'ID_ORDEN_TRASLADO';
    const subsidiaryKey = 'SUBSIDIARIA';
    const locOriginKey = 'UBICACION_ORIGEN';
    const locDestKey = 'UBICACION_DESTINO';

    if (!req?.[extKey]) errors.push('ID_ORDEN_TRASLADO es requerido');
    if (!req?.[locOriginKey]) errors.push('UBICACION_ORIGEN es requerida');
    if (!req?.[locDestKey]) errors.push('UBICACION_DESTINO es requerida');

    if (!Array.isArray(req?.items) || req.items.length === 0) {
      errors.push('Debe enviar al menos una línea en items');
    }

    if (req?.[locOriginKey] && req?.[locDestKey] && req[locOriginKey] === req[locDestKey]) {
      errors.push('UBICACION_ORIGEN y UBICACION_DESTINO deben ser diferentes');
    }

    const dupId = req?.[extKey] ? checkDuplicate(req[extKey], search.Type.TRANSFER_ORDER) : null;
    if (dupId) errors.push(`Orden de traslado duplicada: ID_ORDEN_TRASLADO ya existe (internalid ${dupId})`);

    if (errors.length) return err('Errores de validación', errors);

    try {
      const subsidiaryId = req[subsidiaryKey];

      const to = record.create({
        type: record.Type.TRANSFER_ORDER,
        isDynamic: false
      });

      to.setValue({ fieldId: F.EXTERNAL_ID, value: String(req[extKey]) });
      to.setValue({ fieldId: F.SUBSIDIARY, value: subsidiaryId });
      to.setValue({ fieldId: F.LOCATION, value: req[locOriginKey] });
      to.setValue({ fieldId: 'memo', value: (req['memo'] || '') });
      to.setValue({ fieldId: 'transferlocation', value: req[locDestKey] });
      to.setValue({ fieldId: 'incoterm', value: 6 });

      const itemKey = 'ID_ARTICULO';
      const qtyKey = 'CANTIDAD';

      let lineIndex = 0;
      let validLines = 0;

      for (const ln of req.items) {
        const itemId = findItemId(ln[itemKey]);
        if (!itemId) {
          warnings.push(`Ítem no encontrado: ${j(ln[itemKey])}`);
          continue;
        }

        const qty = numOrNull(ln[qtyKey]);
        if (qty == null || qty <= 0) {
          warnings.push(`Cantidad inválida para item ${itemId}: ${ln[qtyKey]}`);
          continue;
        }

        to.setSublistValue({
          sublistId: 'item',
          fieldId: 'item',
          line: lineIndex,
          value: itemId
        });

        to.setSublistValue({
          sublistId: 'item',
          fieldId: 'quantity',
          line: lineIndex,
          value: qty
        });

        lineIndex++;
        validLines++;
      }

      if (validLines === 0) {
        return err('Ninguna línea fue válida', warnings);
      }

      const id = to.save({
        enableSourcing: true,
        ignoreMandatoryFields: false
      });

      const tranId = search.lookupFields({
        type: search.Type.TRANSFER_ORDER,
        id,
        columns: ['tranid']
      }).tranid;

      return {
        success: true,
        id,
        tranId,
        documentType: 'transferorder',
        lineasProcesadas: validLines,
        ...(warnings.length && { warnings })
      };

    } catch (e) {
      log.error('POST_TRANSFER_ORDER_ERROR', e);
      return err(e.message || 'Error inesperado al crear orden de traslado', null, 500);
    }
  }

  // ==========================
  //  ROUTER
  // ==========================
  function routeGET(params) {
    const endpoint = (params?.endpoint || '').toLowerCase();

    switch (endpoint) {
      case 'prices':
        return getPrices(params);
      case 'customer':
      case 'cliente':
        return getCustomer(params);
      case 'listcustomers':
        return listCustomers(params);
      case 'item':
      case 'articulo':
        return getItem(params);
      default:
        return err('Endpoint GET no soportado', {
          endpoint,
          soportados: ['prices', 'customers', 'items', 'listcustomers']
        });
    }
  }

  function routePOST(body) {
    const req = asObj(body);
    const endpoint = (req?.endpoint || req?.TIPO_DOCUMENTO || '').toLowerCase();

    switch (endpoint) {
      case 'salesorder':
        return createSalesTransaction(body, 'salesorder');
      case 'invoice':
        return createSalesTransaction(body, 'invoice');
      case 'creditmemo':
      case 'notacredito':
        return createSalesTransaction(body, 'creditmemo');
      case 'inventoryadjustment':
      case 'ajusteinventario':
        return createInventoryAdjustment(body);
      case 'inventorytransfer':
      case 'trasladoinventario':
        return createInventoryTransfer(body);
      case 'transferorder':
      case 'ordentraslado':
        return createTransferOrder(body);
      default:
        return err('Endpoint POST no soportado', {
          endpoint,
          soportados: ['salesorder', 'invoice', 'creditmemo', 'inventoryadjustment', 'inventorytransfer', 'transferorder']
        });
    }
  }

  return { get: routeGET, post: routePOST };
});