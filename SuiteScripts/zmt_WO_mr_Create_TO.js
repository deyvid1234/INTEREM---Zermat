/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 */
define(['N/search', 'N/record', 'N/log'], 
(search, record, log) => {

    const SNAP_STATUS = {
        PENDING: 1,
        PROCESSED: 2
    };

    const CATEGORY_ORIGIN_MAP = {
        9: 9,
        5: 8,
        12: 10,
        10: 12,
        11: 11,
        8: 13,
        17: 18,
        16: 17
    };

    function resolveOrigin(categoryId, locationTo) {

        if (CATEGORY_ORIGIN_MAP[categoryId]) {
            return CATEGORY_ORIGIN_MAP[categoryId];
        }

        if (locationTo == 18) {
            return 9;
        }

        return 8;
    }

    function getInputData() {

        return search.create({
            type: 'customrecord_wo_comp_snapshot',
            filters: [
                ['custrecord_snap_status', 'is', SNAP_STATUS.PENDING]
            ],
            columns: [
                'internalid',
                'custrecord_snap_wo',
                'custrecord_snap_item',
                'custrecord_snap_qty_req',
                'custrecord_snap_location_to'
            ]
        });
    }

    function map(context) {

        const result = JSON.parse(context.value);

        const snapshotId = result.id;
        const woId = result.values.custrecord_snap_wo.value;
        const itemId = result.values.custrecord_snap_item.value;
        const qty = result.values.custrecord_snap_qty_req;
        const locationTo = result.values.custrecord_snap_location_to.value;

        try {

            const itemLookup = search.lookupFields({
                type: search.Type.ITEM,
                id: itemId,
                columns: ['planningitemcategory']
            });

            const categoryId = itemLookup.planningitemcategory?.[0]?.value;

            const locationFrom = resolveOrigin(categoryId, locationTo);

            const key = `${woId}|${locationFrom}`;

            context.write({
                key: key,
                value: {
                    snapshotId,
                    woId,
                    itemId,
                    qty,
                    locationTo,
                    locationFrom
                }
            });

        } catch (e) {
            log.error('MAP ERROR', e);
        }
    }

    function reduce(context) {

        const [woId, locationFrom] = context.key.split('|');

        const lines = context.values.map(v => JSON.parse(v));

        const locationTo = lines[0].locationTo;

        const woData = search.lookupFields({
            type: search.Type.WORK_ORDER,
            id: woId,
          columns: ['tranid', 'custbody_zrmt_ot_lineaprod']
        });

        const woTran = woData.tranid || '';

        try {

            const toRec = record.create({
                type: record.Type.TRANSFER_ORDER,
                isDynamic: true
            });

            toRec.setValue({
                fieldId: 'subsidiary',
                value: 2
            });

            toRec.setValue({
                fieldId: 'incoterm',
                value: 6
            });

            toRec.setValue({
                fieldId: 'custbody_int_ot_numot',
                value: woId
            });

            toRec.setValue({
                fieldId: 'orderstatus',
                value: 'B' // Pending Fulfillment = 'B'
            });

            toRec.setValue({
                fieldId: 'location',
                value: parseInt(locationFrom)
            });

            toRec.setValue({
                fieldId: 'transferlocation',
                value: parseInt(locationTo)
            });

            toRec.setValue({
                fieldId: 'custbody_related_wo',
                value: woId
            });

            if (woData.custbody_zrmt_ot_lineaprod && woData.custbody_zrmt_ot_lineaprod.length > 0) {
                toRec.setValue({
                    fieldId: 'custbody_zrmt_ot_lineaprod',
                    value: woData.custbody_zrmt_ot_lineaprod[0].value
                });
            }

            toRec.setValue({
                fieldId: 'memo',
                value: `TO creada para WO ${woTran} desde snapshot`
            });

            lines.forEach(line => {

                toRec.selectNewLine({ sublistId: 'item' });

                toRec.setCurrentSublistValue({
                    sublistId: 'item',
                    fieldId: 'item',
                    value: line.itemId
                });

                toRec.setCurrentSublistValue({
                    sublistId: 'item',
                    fieldId: 'quantity',
                    value: line.qty
                });

                toRec.commitLine({ sublistId: 'item' });
            });

            const toId = toRec.save();

            const toTranData = search.lookupFields({
                type: search.Type.TRANSFER_ORDER,
                id: toId,
                columns: ['tranid']
            });
            
            const toTranId = toTranData.tranid;

            log.audit(`TO creada WO ${woTran}`, toTranId);

            // actualizar snapshots
            lines.forEach(line => {

                record.submitFields({
                    type: 'customrecord_wo_comp_snapshot',
                    id: line.snapshotId,
                    values: {
                        custrecord_snap_to: toId,
                        custrecord_snap_location_from: parseInt(locationFrom),
                        custrecord_snap_status: SNAP_STATUS.PROCESSED
                    }
                });
            });

            //Actualizar los registros de línea
            const lineSearch = search.create({
                type: 'customrecord_wo_exec_line',
                filters: [
                    ['custrecord_line_wo', 'anyof', woId],
                    'AND',
                    ['custrecord_line_status', 'anyof', SNAP_STATUS.PENDING]
                ],
                columns: ['internalid']
            });
            
            lineSearch.run().each(function(result) {
                const recId = result.getValue({ name: 'internalid' });

                record.submitFields({
                    type: 'customrecord_wo_exec_line',
                    id: recId,
                    values: {
                        custrecord_line_status: SNAP_STATUS.PROCESSED,
                        custrecord_line_to: toId
                    },
                    options: {
                        enableSourcing: false,
                        ignoreMandatoryFields: true
                    }
                });
            });

        } catch (e) {
            log.error('REDUCE ERROR WO ' + woTran, e);
        }
    }

    function summarize(summary) {
        log.audit('SUMMARY', 'Transfer Orders generadas');
    }

    return {
        getInputData,
        map,
        reduce,
        summarize
    };
});