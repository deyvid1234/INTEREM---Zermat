/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/search', 'N/log'], (record, search, log) => {

    //CONFIGURAR IDS
    const LOCATION_MANUFACTURA = 18;
    const LOCATION_PRODUCCION = 16;
    const CATEGORY_AROMAS_GRANELES = '17';

    function afterSubmit(context) {

        if (context.type !== context.UserEventType.CREATE) return;

        const newRec = context.newRecord;

        // =========================
        // VALIDAR BACKFLUSH
        // =========================
        const isBackflush = newRec.getValue('isbackflush');
        if (!isBackflush) {
            log.debug('SKIP', 'No es Backflush');
            return;
        }

        const location = newRec.getValue('location');
        const trandate = newRec.getValue('trandate');
        const assemblyItemId = newRec.getValue('item');
        const workOrderId = newRec.getValue('createdfrom');

        let workOrderNumber = '';

        if (workOrderId) {
            const woLookup = search.lookupFields({
                type: search.Type.WORK_ORDER,
                id: workOrderId,
                columns: ['tranid']
            });

            workOrderNumber = woLookup.tranid;
        }

        log.debug('START', `WO Completion: ${newRec.id} | WO: ${workOrderNumber}`);
        // log.audit('PROCESO WO', `WO: ${workOrderNumber} - Completion: ${newRec.id}`);

        // =========================
        // DÍAS DEL ITEM
        // =========================
        let daysToAdd = 0;

        if (assemblyItemId) {
            const itemLookup = search.lookupFields({
                type: search.Type.ITEM,
                id: assemblyItemId,
                columns: ['custitem_zi_item_cantdias']
            });

            daysToAdd = parseInt(itemLookup.custitem_zi_item_cantdias) || 0;
        }

        // =========================
        // LOAD ÚNICO
        // =========================
        const woComp = record.load({
            type: record.Type.WORK_ORDER_COMPLETION,
            id: newRec.id,
            isDynamic: false
        });

        let expirationDate = null;

        // =========================
        // MANUFACTURA
        // =========================
        if (location == LOCATION_MANUFACTURA) {

            log.debug('ESCENARIO', 'MANUFACTURA');

            let baseDate = getBaseDateFromAssemblyLot_MFG(woComp);

            if (!baseDate) {
                baseDate = trandate ? new Date(trandate) : new Date();
            }

            expirationDate = addDays(baseDate, daysToAdd);
        }

        // =========================
        // PRODUCCIÓN
        // =========================
        else if (location == LOCATION_PRODUCCION) {

            log.debug('ESCENARIO', 'PRODUCCION');

            expirationDate = getExpirationFromSemifinished(woComp);

            if (!expirationDate) {
                let baseDate = trandate ? new Date(trandate) : new Date();
                expirationDate = addDays(baseDate, daysToAdd);
            }
        }

        // =========================
        // FALLBACK FINAL (OBLIGATORIO)
        // =========================
        if (!expirationDate) {

            log.error('FALLBACK FINAL', 'No se pudo determinar, usando trandate + días');

            let baseDate = trandate ? new Date(trandate) : new Date();
            expirationDate = addDays(baseDate, daysToAdd);
        }

        // =========================
        // APLICAR SIEMPRE
        // =========================
        try {

            let invDetail = woComp.getSubrecord({ fieldId: 'inventorydetail' });

            if (invDetail) {

                let count = invDetail.getLineCount({ sublistId: 'inventoryassignment' });

                for (let i = 0; i < count; i++) {

                    invDetail.setSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'expirationdate',
                        line: i,
                        value: expirationDate
                    });
                }
            }

            woComp.save();

        } catch (e) {
            log.error('ERROR FINAL', e);
        }

        log.debug('END', '=== FIN ===');
    }

    // =====================================================
    function getBaseDateFromAssemblyLot_MFG(woComp) {

        try {

            let invDetail = woComp.getSubrecord({ fieldId: 'inventorydetail' });
            if (!invDetail) return null;

            let lotNumber = invDetail.getSublistText({
                sublistId: 'inventoryassignment',
                fieldId: 'receiptinventorynumber',
                line: 0
            });

            let parsed = parseLotToDate(lotNumber);
            if (!parsed) return null;

            return new Date(parsed.getFullYear(), parsed.getMonth(), 1);

        } catch (e) {
            return null;
        }
    }

    // =====================================================
    function getExpirationFromSemifinished(woComp) {

        let componentCount = woComp.getLineCount({ sublistId: 'component' });
        const itemCache = {};

        for (let i = 0; i < componentCount; i++) {

            let compItemId = woComp.getSublistValue({
                sublistId: 'component',
                fieldId: 'item',
                line: i
            });

            if (!itemCache[compItemId]) {
                itemCache[compItemId] = search.lookupFields({
                    type: search.Type.ITEM,
                    id: compItemId,
                    columns: ['planningitemcategory']
                });
            }

            const lookup = itemCache[compItemId];

            const category = lookup.planningitemcategory?.[0]?.value || '';

            if (category !== CATEGORY_AROMAS_GRANELES) continue;

            let inventoryDetail = woComp.getSublistSubrecord({
                sublistId: 'component',
                fieldId: 'componentinventorydetail',
                line: i
            });

            if (!inventoryDetail) continue;

            let expiration = inventoryDetail.getSublistValue({
                sublistId: 'inventoryassignment',
                fieldId: 'expirationdate',
                line: 0
            });

            if (expiration) {
                return new Date(expiration);
            }
        }

        return null;
    }

    // =====================================================
    function addDays(date, days) {
        const d = new Date(date);
        d.setDate(d.getDate() + days);
        return d;
    }

    // =====================================================
    function parseLotToDate(lotNumber) {

        if (!lotNumber) return null;

        let cleanLot = lotNumber.includes('-') ? lotNumber.split('-')[0] : lotNumber;

        if (/^\d{2}[A-L]\d{2}$/.test(cleanLot)) {

            const year = 2000 + parseInt(cleanLot.substring(0, 2));
            const month = 'ABCDEFGHIJKL'.indexOf(cleanLot[2]);
            const day = parseInt(cleanLot.substring(3, 5));

            return new Date(year, month, day);
        }

        if (/^\d{6}$/.test(cleanLot)) {

            const year = 2000 + parseInt(cleanLot.substring(0, 2));
            const month = parseInt(cleanLot.substring(2, 4)) - 1;
            const day = parseInt(cleanLot.substring(4, 6));

            return new Date(year, month, day);
        }

        return null;
    }

    return { afterSubmit };
});