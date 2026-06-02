/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/ui/serverWidget', 'N/search', 'N/log', 'N/record', 'N/task', 'N/runtime'], 
(ui, search, log, record, task, runtime) => {

    function onRequest(context) {

        const request = context.request;
        const params = request.parameters;

        const WO_TYPE = {
          INTERNA: 1,
          EXTERNA: 2
        };

        // =========================
        // POST → CREAR BATCH + MR
        // =========================
        if (request.method === 'POST' && params.custpage_action === 'generate') {

            const processedWOMap = getProcessedWOMap();

            const selectedWO = params.custpage_selected
                ? params.custpage_selected.split(',')
                : [];

            const woToProcess = selectedWO.filter(woId => !processedWOMap[woId]);

            log.debug('WO FILTRADAS', {
                originales: selectedWO,
                aProcesar: woToProcess
            });

            if (woToProcess.length) {
                try {

                    const batchRec = record.create({
                        type: 'customrecord_wo_exec_batch'
                    });

                    batchRec.setValue({
                        fieldId: 'custrecord_batch_status',
                        value: 1
                    });

                    batchRec.setValue({
                        fieldId: 'custrecord_batch_user',
                        value: runtime.getCurrentUser().id
                    });

                    batchRec.setValue({
                        fieldId: 'custrecord_batch_date',
                        value: new Date()
                    });
                    
                    const now = new Date();

                    const batchName = `BATCH-${now.getFullYear()}${(now.getMonth()+1)
                        .toString().padStart(2,'0')}${now.getDate()
                        .toString().padStart(2,'0')}-${now.getTime()}`;

                    batchRec.setValue({
                        fieldId: 'name',
                        value: batchName
                    });

                    const batchId = batchRec.save();

                    // =========================
                    // CREAR LÍNEAS
                    // =========================
                    woToProcess.forEach(woId => {

                        const woData = search.lookupFields({
                            type: search.Type.WORK_ORDER,
                            id: woId,
                            columns: ['item', 'quantity', 'location', 'outsourced']
                        });
                        const woType = woData.outsourced
                          ? WO_TYPE.EXTERNA
                          : WO_TYPE.INTERNA;

                        const lineRec = record.create({
                            type: 'customrecord_wo_exec_line'
                        });

                        const now = new Date();
                      
                        lineRec.setValue({
                            fieldId: 'name',
                            value: `LINE-${woId}-${now.getTime()}`
                        });

                        lineRec.setValue({
                            fieldId: 'custrecord_line_batch',
                            value: batchId
                        });

                        lineRec.setValue({
                            fieldId: 'custrecord_line_wo',
                            value: woId
                        });

                        if (woData.item?.length) {
                            lineRec.setValue({
                                fieldId: 'custrecord_line_item',
                                value: woData.item[0].value
                            });
                        }

                        lineRec.setValue({
                            fieldId: 'custrecord_line_qty',
                            value: woData.quantity || 0
                        });

                        if (woData.location?.length) {
                            lineRec.setValue({
                                fieldId: 'custrecord_line_location',
                                value: woData.location[0].value
                            });
                        }

                        lineRec.setValue({
                            fieldId: 'custrecord_line_status',
                            value: 1
                        });

                        lineRec.setValue({
                            fieldId: 'custrecord_line_type',
                            value: woType
                        });

                        lineRec.save();
                    });

                    // =========================
                    // DISPARAR MR
                    // =========================
                    task.create({
                        taskType: task.TaskType.MAP_REDUCE,
                        scriptId: 'customscript_mr_wo_snapshot',
                        deploymentId: 'customdeploy_mr_wo_snapshot',
                        params: {
                            custscript_batch_id: batchId
                        }
                    }).submit();

                    log.audit('BATCH OK', batchId);

                } catch (e) {
                    log.error('ERROR POST', e);
                }
            }
        }

        renderForm(context, params);
    }

    // =====================================================
    function renderForm(context, params) {

        const form = ui.createForm({
            title: 'Generador de Transferencias por WO'
        });

        // =========================
        // CAMPOS OCULTOS
        // =========================
        const actionField = form.addField({
            id: 'custpage_action',
            type: ui.FieldType.TEXT,
            label: 'Action'
        });
        actionField.updateDisplayType({ displayType: ui.FieldDisplayType.HIDDEN });

        const selectedField = form.addField({
            id: 'custpage_selected',
            type: ui.FieldType.LONGTEXT,
            label: 'Selected WO'
        });
        selectedField.updateDisplayType({ displayType: ui.FieldDisplayType.HIDDEN });

        // =========================
        // FILTROS
        // =========================
        const fromDate = form.addField({ id: 'custpage_fromdate', type: ui.FieldType.DATE, label: 'Desde' });
        const toDate = form.addField({ id: 'custpage_todate', type: ui.FieldType.DATE, label: 'Hasta' });

        const location = form.addField({
            id: 'custpage_location',
            type: ui.FieldType.SELECT,
            label: 'Ubicación',
            source: 'location'
        });

        const woField = form.addField({
            id: 'custpage_wo',
            type: ui.FieldType.SELECT,
            label: 'Orden de Trabajo',
            source: 'workorder'
        });

        const typeField = form.addField({
            id: 'custpage_type',
            type: ui.FieldType.SELECT,
            label: 'Tipo'
        });

        typeField.addSelectOption({ value: '', text: '' });
        typeField.addSelectOption({ value: 'interna', text: 'Interna' });
        typeField.addSelectOption({ value: 'externa', text: 'Externa' });

        // =========================
        // PERSISTENCIA
        // =========================
        if (params.custpage_fromdate) fromDate.defaultValue = params.custpage_fromdate;
        if (params.custpage_todate) toDate.defaultValue = params.custpage_todate;
        if (params.custpage_location) location.defaultValue = params.custpage_location;
        if (params.custpage_wo) woField.defaultValue = params.custpage_wo;
        if (params.custpage_type) typeField.defaultValue = params.custpage_type;

        // =========================
        // BOTONES
        // =========================
        form.addSubmitButton({ label: 'Buscar' });

        form.addButton({
            id: 'custpage_generate',
            label: 'Generar Transferencias',
            functionName: 'generateTransfers'
        });

        form.clientScriptModulePath = './zmt_WO_cs_generate.js';

        // =========================
        // VALIDACIÓN FILTROS
        // =========================
        if (!params.custpage_fromdate && !params.custpage_wo) {
            context.response.writePage(form);
            return;
        }

        // =========================
        // SUBLIST
        // =========================
        const sublist = form.addSublist({
            id: 'custpage_results',
            type: ui.SublistType.LIST,
            label: 'Órdenes de Trabajo'
        });

        sublist.addMarkAllButtons();

        sublist.addField({ id: 'select', type: ui.FieldType.CHECKBOX, label: 'Seleccionar' });
        sublist.addField({ id: 'woid', type: ui.FieldType.TEXT, label: 'WO ID' })
            .updateDisplayType({ displayType: ui.FieldDisplayType.HIDDEN });

        sublist.addField({ id: 'wonumber', type: ui.FieldType.TEXT, label: 'WO' });
        sublist.addField({ id: 'item', type: ui.FieldType.TEXT, label: 'Item' });
        sublist.addField({ id: 'desc', type: ui.FieldType.TEXT, label: 'Descripción' });
        sublist.addField({ id: 'qty', type: ui.FieldType.FLOAT, label: 'Cantidad' });
        sublist.addField({ id: 'location', type: ui.FieldType.TEXT, label: 'Ubicación' });
        sublist.addField({ id: 'startdate', type: ui.FieldType.DATE, label: 'Fecha Inicio' });
        sublist.addField({ id: 'type', type: ui.FieldType.TEXT, label: 'Tipo' });
        sublist.addField({ id: 'status', type: ui.FieldType.TEXT, label: 'Estado' });
        sublist.addField({ id: 'processed', type: ui.FieldType.TEXT, label: 'Procesada' });

        // =========================
        // 🔥 TU SEARCH ORIGINAL (RESTAURADO)
        // =========================
        const filters = buildFilters(params);

        const processedWOMap = getProcessedWOMap();

        const woSearch = search.create({
            type: search.Type.WORK_ORDER,
            filters: filters,
            columns: [
                'internalid',
                'tranid',
                'item',
                'quantity',
                'location',
                'startdate',
                'status',
                search.createColumn({ name: 'displayname', join: 'item' })
            ]
        });

        let i = 0;

        woSearch.run().each(result => {

            const woId = result.getValue('internalid');

            const lookup = search.lookupFields({
                type: search.Type.WORK_ORDER,
                id: woId,
                columns: ['outsourced']
            });

            const type = lookup.outsourced ? 'Externa' : 'Interna';

            const description = result.getValue({
                name: 'displayname',
                join: 'item'
            });

            sublist.setSublistValue({ id: 'woid', line: i, value: woId });
            sublist.setSublistValue({ id: 'wonumber', line: i, value: result.getValue('tranid') });
            sublist.setSublistValue({ id: 'item', line: i, value: result.getText('item') });

            if (description) {
                sublist.setSublistValue({ id: 'desc', line: i, value: description });
            }

            sublist.setSublistValue({ id: 'qty', line: i, value: result.getValue('quantity') });
            sublist.setSublistValue({ id: 'location', line: i, value: result.getText('location') });

            if (result.getValue('startdate')) {
                sublist.setSublistValue({
                    id: 'startdate',
                    line: i,
                    value: result.getValue('startdate')
                });
            }

            sublist.setSublistValue({ id: 'type', line: i, value: type });
            sublist.setSublistValue({ id: 'status', line: i, value: result.getText('status') });

            const isProcessed = processedWOMap[woId] ? true : false;
            sublist.setSublistValue({ id: 'processed', line: i, value: isProcessed ? '✔ Procesada' : 'Pendiente' });

            i++;
            return true;
        });

        context.response.writePage(form);
    }

    function getProcessedWOMap() {

        const processedMap = {};

        const snapshotSearch = search.create({
            type: 'customrecord_wo_comp_snapshot',
            filters: [
                ['custrecord_snap_status', 'anyof', 2] // PROCESSED
            ],
            columns: [
                'custrecord_snap_wo'
            ]
        });

        snapshotSearch.run().each(result => {

            const woField = result.getValue('custrecord_snap_wo');

            if (woField) {
                processedMap[woField] = true;
            }

            return true;
        });

        return processedMap;
    }

    function buildFilters(params) {
        let filters = [
            ['mainline', 'is', 'T'],
            'AND',
            ['status', 'anyof', 'WorkOrd:B']
        ];

        const { custpage_fromdate, custpage_todate, custpage_location, custpage_wo, custpage_type } = params;

        if (custpage_fromdate && custpage_todate) {
            filters.push('AND', ['startdate', 'within', custpage_fromdate, custpage_todate]);
        } else if (custpage_fromdate) {
            filters.push('AND', ['startdate', 'onorafter', custpage_fromdate]);
        } else if (custpage_todate) {
            filters.push('AND', ['startdate', 'onorbefore', custpage_todate]);
        }

        if (custpage_location) {
            filters.push('AND', ['location', 'anyof', custpage_location]);
        }

        if (custpage_wo) {
            filters.push('AND', ['internalid', 'anyof', custpage_wo]);
        }

        if (custpage_type === 'interna') {
            filters.push('AND', ['outsourced', 'is', 'F']);
        }

        if (custpage_type === 'externa') {
            filters.push('AND', ['outsourced', 'is', 'T']);
        }

        return filters;
    }

    return { onRequest };
});