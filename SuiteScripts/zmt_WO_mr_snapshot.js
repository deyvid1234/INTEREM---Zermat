/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 */
define(['N/search', 'N/record', 'N/runtime', 'N/task', 'N/log'], 
(search, record, runtime, task, log) => {

    const SNAP_STATUS = {
        PENDING: 1 
    };

    function getInputData() {

        const batchId = runtime.getCurrentScript().getParameter({
            name: 'custscript_batch_id'
        });

        log.debug('START M/R BATCHID ', batchId);

        return search.create({
            type: 'customrecord_wo_exec_line',
            filters: [
                ['custrecord_line_batch', 'is', batchId]
            ],
            columns: [
                'internalid',
                'custrecord_line_batch',
                'custrecord_line_wo',
                'custrecord_line_location'
            ]
        });
    }

    function map(context) {

        const result = JSON.parse(context.value);
        const batchId = result.values.custrecord_line_batch.value;
        const woId = result.values.custrecord_line_wo.value;
        const locationTo = result.values.custrecord_line_location.value;

        try {

            const woRec = record.load({
                type: record.Type.WORK_ORDER,
                id: woId,
                isDynamic: false
            });

            const lineCount = woRec.getLineCount({
                sublistId: 'item' 
            });

            log.debug('COMPONENT COUNT WO ' + woId, lineCount);

            for (let i = 0; i < lineCount; i++) {

                const item = woRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'item',
                    line: i
                });

                const qty = woRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'quantity',
                    line: i
                });

                const snap = record.create({
                    type: 'customrecord_wo_comp_snapshot'
                });

                snap.setValue({
                    fieldId: 'name',
                    value: `SNAP-${woId}-${i}-${Date.now()}`
                });

                snap.setValue({
                    fieldId: 'custrecord_snap_batch',
                    value: batchId
                });

                snap.setValue({
                    fieldId: 'custrecord_snap_wo',
                    value: woId
                });

                snap.setValue({
                    fieldId: 'custrecord_snap_item',
                    value: item
                });

                snap.setValue({
                    fieldId: 'custrecord_snap_qty_req',
                    value: qty
                });

                snap.setValue({
                    fieldId: 'custrecord_snap_location_to',
                    value: locationTo
                });

                snap.setValue({
                    fieldId: 'custrecord_snap_status',
                    value: SNAP_STATUS.PENDING 
                });

                snap.save();
            }

        } catch (e) {
            log.error('MAP ERROR WO ' + woId, e);
        }
    }

    function summarize(summary) {
        log.audit('SUMMARY', 'Snapshot generado');
        
        const mrTO = task.create({
            taskType: task.TaskType.MAP_REDUCE,
            scriptId: 'customscript_zmt_mr_create_to',
            deploymentId: 'customdeploy_zmt_mr_create_to'
        });

        mrTO.submit();
      
    }

    return {
        getInputData,
        map,
        summarize
    };
});