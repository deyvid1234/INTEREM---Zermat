  /**
   * @NApiVersion 2.1
   * @NScriptType UserEventScript
   * @NModuleScope Public
   */
  define(['N/record', 'N/log', 'N/runtime', 'N/search', 'N/error'], (record, log, runtime, search, error) => {

    const F = {
      // Sales Order
      TIPO_VENTA: 'custbody_zrmt_tipo_venta',               // 1=Directa, 2=Consignación
      DESTINO: 'custbody_zrmt_consignacion_destino',        // Location destino (SO)
      SO_TO_LINK: 'custbody_zrmt_to_link',                  // Link a Transfer Order (SO & OVC)
      SO_OVC_LINK: 'custbody_zrmt_ovc_link',                // Link a OVC TRANSACCIÓN (SO & TO)
      SO_OVC_REC_LINK: 'custbody_zrmt_ovc_rec_link',        // Link al REGISTRO OVC (ajusta si tu ID es distinto)

      // Transfer Order (opcional: link al registro OVC si creaste el campo)
      TO_OVC_REC_LINK: 'custbody_zrmt_ovc_rec_link',     // Ajusta si tu ID es distinto

      // OVC (custom transaction)
      OVC_SO_LINK: 'custbody_zrmt_so_link',                 // Link a SO (OVC & TO)
      OVC_TO_LINK: 'custbody_zrmt_to_link',                 // Link a TO (OVC & SO)

      // Estándar
      SUBSIDIARY: 'subsidiary',
      LOCATION: 'location',
      ENTITY: 'entity',
      TRANDATE: 'trandate'
    };

    const TYPES = {
      OVC: 'customsale_zrmt_ovc',                           // Transacción personalizada (modo antiguo)
      TRANSFER_ORDER: 'transferorder',
      SALES_ORDER: 'salesorder',
      OVC_REC: 'customrecord_zrmt_orden_consignacion'       // Registro encabezado (modo nuevo)
    };

    // Header fields del registro
    const OVC_REC_FIELDS = {
      ENTITY:     'custrecord_consig_customer',             // cliente
      LOCATION:   'custrecord_consig_location',             // ubicación
      SO_LINK:    'custrecord_consig_salesorder',           // link a SO
      TO_LINK:    'custrecord_consig_transfer_order',       // link a TO
      SUBSIDIARY: 'custrecord_consig_subsidiary'            // subsidiaria (opcional)
    };

    // Sublista de líneas en el registro (tipo “recmach*”)
    const OVC_REC_SUBLIST_ID = 'recmachcustrecord_zrmt_consig_item_parent';
    const OVC_REC_LINE_FIELDS = {
      ITEM: 'custrecord_zrmt_consig_item_item',             // artículo
      QTY:  'custrecord_zrmt_consig_item_qty'               // cantidad
    };

    // Conmutador de modo (por parámetro, por defecto = registro)
    function getTargetMode() {
      const modeParam = runtime.getCurrentScript().getParameter({ name: 'custscript_zrmt_target_mode' });
      const mode = (modeParam || 'ovc_rec').toString().trim();
      return mode === 'ovc_txn' ? 'ovc_txn' : 'ovc_rec'; // por defecto 'ovc_rec'
    }

    function beforeSubmit(ctx) {
      const sales = ctx.newRecord;

      if (ctx.type !== ctx.UserEventType.CREATE &&
          ctx.type !== ctx.UserEventType.EDIT) {
        return;
      }

      // Validar el tipo de registro
      if (ctx.newRecord.type !== 'salesorder' && ctx.newRecord.type !== 'invoice') {
        return;
      }

      const customer = sales.getValue({fieldId: 'entity'});
      const shippingAddress = sales.getValue({fieldId: 'shipaddresslist'});
      const tipoVenta = sales.getValue({fieldId: 'custbody_zrmt_tipo_venta'});
      const ubicacionDestino = sales.getValue({fieldId: 'custbody_zrmt_consignacion_destino'});

      log.audit('BEFORE_SUBMIT', {customer, shippingAddress, tipoVenta, ubicacionDestino});

      if (tipoVenta == 2 && customer) {
        const customerFields = search.lookupFields({
          type: search.Type.CUSTOMER,
          id: customer,
          columns: ['custentity_es_consignacion']
        });

        const esConsignacion = customerFields.custentity_es_consignacion;
        log.audit('VALIDACION_CONSIGNACION', {customer, esConsignacion});

        if (!esConsignacion) {
          throw error.create({
            name: 'CLIENTE_NO_CONSIGNACION',
            message: 'El cliente seleccionado no está habilitado para ventas de consignación. Por favor, verifique la configuración del cliente o cambie el tipo de venta.',
            notifyOff: true
          });
        }
      }

      if (tipoVenta == 2 && !ubicacionDestino && shippingAddress) {
        const customerRecord = record.load({type: 'customer', id: customer, isDynamic: false});

        const lineCount = customerRecord.getLineCount({ sublistId: 'addressbook' });
        for (let i = 0; i < lineCount; i++) {
          const idAddress = customerRecord.getSublistValue({sublistId: 'addressbook', fieldId: 'internalid', line: i});
          log.debug('ID_ADDRESS', idAddress);
          if (idAddress == shippingAddress) {
            const addressRecord = customerRecord.getSublistSubrecord({
              sublistId: 'addressbook',
              fieldId: 'addressbookaddress',
              line: i
            });

            const sucursal = addressRecord.getValue({fieldId: 'custrecordzermat_ubicacion'});
            log.audit('SUCURSAL', sucursal);
            if (sucursal) {
              sales.setValue({fieldId: 'custbody_zrmt_consignacion_destino', value: sucursal});
              return;
            }
          }
        }
      }
    }

    function afterSubmit(ctx) {
      try {
        // afterSubmit solo aplica a Sales Order
        if (ctx.newRecord.type !== 'salesorder') return;

        const soId = ctx?.newRecord?.id;
        log.audit('UE_START', `type=${ctx.type} soId=${soId || 'N/A'}`);
        if (!soId) return;

        const mode = getTargetMode(); // default: ovc_rec
        log.audit('MODE', `TARGET_MODE=${mode}`);

        const so = record.load({ type: TYPES.SALES_ORDER, id: soId, isDynamic: false });

        const tipoVenta     = Number(so.getValue(F.TIPO_VENTA)) || 0;
        const destinoId     = so.getValue(F.DESTINO);
        const hasToLink     = !!so.getValue(F.SO_TO_LINK);
        const hasOvcLink    = !!so.getValue(F.SO_OVC_LINK);
        const hasOvcRecLink = !!so.getValue(F.SO_OVC_REC_LINK);

        if (tipoVenta !== 2) { log.debug('NO_CONSIGNACION', `SO ${soId} no es consignación.`); return; }
        if (!destinoId)     { log.error('DESTINO_FALTA', `SO ${soId}: falta ${F.DESTINO}.`);   return; }
        if (hasToLink || hasOvcLink || hasOvcRecLink) {
          log.debug('IDEMPOTENCIA', `SO ${soId}: ya tenía vínculos (TO=${hasToLink}, OVC_TXN=${hasOvcLink}, OVC_REC=${hasOvcRecLink}).`);
          return;
        }

        const soSubsidiary = so.getValue(F.SUBSIDIARY);
        const soLocation   = so.getValue(F.LOCATION);
        const soEntity     = so.getValue(F.ENTITY);
        const soDate       = so.getValue(F.TRANDATE);

        if (!soLocation) { log.error('SO_SIN_LOCATION', `SO ${soId}: sin ubicación origen.`); return; }
        if (!soEntity)   { log.error('SO_SIN_CLIENTE',   `SO ${soId}: sin cliente.`);         return; }

        // 1️⃣ Crear Transfer Order
        const toId = createTransferOrder({
          fromLocation: soLocation,
          toLocation: destinoId,
          date: soDate,
          subsidiary: soSubsidiary,
          so
        });
        log.audit('TO_CREATED', `SO ${soId} → TO ${toId}`);

        // 2️⃣ Crear OVC según modo
        if (mode === 'ovc_txn') {
          const ovcId = createOVCTransaction({ entity: soEntity, subsidiary: soSubsidiary, date: soDate, so, location: soLocation });
          log.audit('OVC_TXN_CREATED', `SO ${soId} → OVC_TXN ${ovcId}`);

          // vínculos transacción
          safeSubmitFields('OVC_LINKS_SET', TYPES.OVC, ovcId, {
            [F.OVC_SO_LINK]: soId,
            [F.OVC_TO_LINK]: toId
          });
          safeSubmitFields('SO_LINKS_SET', TYPES.SALES_ORDER, soId, {
            [F.SO_TO_LINK]: toId,
            [F.SO_OVC_LINK]: ovcId
          });
          safeSubmitFields('TO_LINKS_SET', TYPES.TRANSFER_ORDER, toId, {
            [F.OVC_SO_LINK]: soId,
            [F.SO_OVC_LINK]: ovcId
          });

        } else {
          const ovcRecId = createOVCRecord({
            entity: soEntity,
            subsidiary: soSubsidiary,
            so,
            toId,
            location: destinoId
          });
          log.audit('OVC_REC_CREATED', `SO ${soId} → OVC_REC ${ovcRecId}`);

          // 🔗 Actualizar vínculos en SO y TO
          const soUpdate = { [F.SO_TO_LINK]: toId };
          if (F.SO_OVC_REC_LINK) soUpdate[F.SO_OVC_REC_LINK] = ovcRecId;
          safeSubmitFields('SO_REC_LINK_SET', TYPES.SALES_ORDER, soId, soUpdate);

          // 2) TO: vincular también la SO en la TO (igual que en modo transacción)
          safeSubmitFields('TO_SO_LINK_SET', TYPES.TRANSFER_ORDER, toId, {
            [F.OVC_SO_LINK]: soId
          });

          if (F.TO_OVC_REC_LINK) {
            safeSubmitFields('TO_REC_LINK_SET', TYPES.TRANSFER_ORDER, toId, {
              [F.TO_OVC_REC_LINK]: ovcRecId
            });
          }

          log.audit('CONSIGNACION_OK', `SO ${soId} → TO ${toId} & OVC_REC ${ovcRecId} creados/vinculados.`);
        }

      } catch (e) {
        log.error('AFTERSUBMIT_ERR', e?.message || JSON.stringify(e));
      }
    }

    function safeSubmitFields(tag, type, id, values) {
      try {
        record.submitFields({
          type, id, values,
          options: { enableSourcing: false, ignoreMandatoryFields: true }
        });
        log.debug(tag, `${type} ${id} actualizado.`);
      } catch (e) { log.error(`${tag}_ERR`, e.message || e); }
    }

    // Crear Transfer Order (no dinámico)
    function createTransferOrder({ fromLocation, toLocation, date, subsidiary, so }) {
      const to = record.create({ type: TYPES.TRANSFER_ORDER, isDynamic: false });
      if (subsidiary) to.setValue({ fieldId: F.SUBSIDIARY, value: subsidiary });
      to.setValue({ fieldId: 'transferlocation', value: toLocation });
      to.setValue({ fieldId: 'incoterm', value: 6 });
      to.setValue({ fieldId: F.LOCATION, value: fromLocation });
      if (date) to.setValue({ fieldId: F.TRANDATE, value: date });

      const lineCount = so.getLineCount({ sublistId: 'item' });
      for (let i = 0, line = 0; i < lineCount; i++) {
        const itemId = so.getSublistValue({ sublistId: 'item', fieldId: 'item', line: i });
        const qty = so.getSublistValue({ sublistId: 'item', fieldId: 'quantity', line: i }) || 0;
        if (!itemId || qty <= 0) continue;
        to.setSublistValue({ sublistId: 'item', fieldId: 'item', line, value: itemId });
        to.setSublistValue({ sublistId: 'item', fieldId: 'quantity', line, value: Number(qty) });
        line++;
      }
      return to.save({ enableSourcing: true, ignoreMandatoryFields: true });
    }

    // Crear OVC (modo transacción, legado)
    function createOVCTransaction({ entity, subsidiary, date, so, location }) {
      const ovc = record.create({ type: TYPES.OVC, isDynamic: false });
      if (entity) ovc.setValue({ fieldId: F.ENTITY, value: entity });
      if (subsidiary) ovc.setValue({ fieldId: F.SUBSIDIARY, value: subsidiary });
      if (date) ovc.setValue({ fieldId: F.TRANDATE, value: date });
      if (location) ovc.setValue({ fieldId: F.LOCATION, value: location });
      if (so?.id) ovc.setValue({ fieldId: F.OVC_SO_LINK, value: so.id });

      const count = so.getLineCount({ sublistId: 'item' });
      for (let i = 0, line = 0; i < count; i++) {
        const itemId = so.getSublistValue({ sublistId: 'item', fieldId: 'item', line: i });
        const qty = so.getSublistValue({ sublistId: 'item', fieldId: 'quantity', line: i });
        if (!itemId || qty <= 0) continue;
        ovc.setSublistValue({ sublistId: 'item', fieldId: 'item', line, value: itemId });
        ovc.setSublistValue({ sublistId: 'item', fieldId: 'quantity', line, value: Number(qty) });
        const rate = so.getSublistValue({ sublistId: 'item', fieldId: 'rate', line: i });
        if (rate) ovc.setSublistValue({ sublistId: 'item', fieldId: 'rate', line, value: Number(rate) });
        line++;
      }
      return ovc.save({ enableSourcing: true, ignoreMandatoryFields: false });
    }

    // Crear Registro OVC (modo nuevo por defecto)
    function createOVCRecord({ entity, subsidiary, so, toId, location }) {
      const rec = record.create({ type: TYPES.OVC_REC, isDynamic: false });

      if (entity)     rec.setValue({ fieldId: OVC_REC_FIELDS.ENTITY,     value: entity });
      if (location)   rec.setValue({ fieldId: OVC_REC_FIELDS.LOCATION,   value: location });
      if (so?.id)     rec.setValue({ fieldId: OVC_REC_FIELDS.SO_LINK,    value: so.id });
      if (toId)       rec.setValue({ fieldId: OVC_REC_FIELDS.TO_LINK,    value: toId });
      if (subsidiary) rec.setValue({ fieldId: OVC_REC_FIELDS.SUBSIDIARY, value: subsidiary });

      const count = so.getLineCount({ sublistId: 'item' });
      for (let i = 0, line = 0; i < count; i++) {
        const itemId = so.getSublistValue({ sublistId: 'item', fieldId: 'item', line: i });
        const qty = so.getSublistValue({ sublistId: 'item', fieldId: 'quantity', line: i });
        if (!itemId || qty <= 0) continue;
        rec.setSublistValue({ sublistId: OVC_REC_SUBLIST_ID, fieldId: OVC_REC_LINE_FIELDS.ITEM, line, value: itemId });
        rec.setSublistValue({ sublistId: OVC_REC_SUBLIST_ID, fieldId: OVC_REC_LINE_FIELDS.QTY, line, value: Number(qty) });
        line++;
      }

      return rec.save({ enableSourcing: true, ignoreMandatoryFields: false });
    }

    return { afterSubmit, beforeSubmit };
  });
