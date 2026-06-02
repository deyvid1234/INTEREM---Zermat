/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(['N/log', 'N/runtime', 'N/ui/serverWidget'], function(log, runtime, serverWidget) {
    var SHIPSTATUS_PERMITIDOS = { b: true, c: true };

    function beforeLoad(context) {
        try {
            if (!context || context.type !== context.UserEventType.VIEW) {
                return;
            }

            var form = context.form;
            var rec = context.newRecord;
            if (!form || !rec) {
                return;
            }

            var shipstatus = String(rec.getValue({ fieldId: 'shipstatus' }) || '').toLowerCase();
            if (!SHIPSTATUS_PERMITIDOS[shipstatus]) {
                return;
            }

            var scriptObj = runtime.getCurrentScript();
            var suiteletScriptId = scriptObj.getParameter({ name: 'custscript_zmt_etq_sl_scriptid' }) || 'customscript_modulo_impresion';
            var suiteletDeployId = scriptObj.getParameter({ name: 'custscript_zmt_etq_sl_deployid' }) || 'customdeploy_modulo_impresion';

            var fldScriptId = form.addField({
                id: 'custpage_zmt_etq_sl_scriptid',
                label: 'SL Script Id',
                type: serverWidget.FieldType.TEXT
            });
            fldScriptId.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
            fldScriptId.defaultValue = suiteletScriptId;

            var fldDeployId = form.addField({
                id: 'custpage_zmt_etq_sl_deployid',
                label: 'SL Deploy Id',
                type: serverWidget.FieldType.TEXT
            });
            fldDeployId.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
            fldDeployId.defaultValue = suiteletDeployId;

            form.clientScriptModulePath = './ItemFulfillmentEtiqueta_CS.js';
            form.addButton({
                id: 'custpage_zmt_btn_imprimir_etiqueta',
                label: 'Imprimir etiqueta',
                functionName: 'openLabelPrintModal'
            });
        } catch (e) {
            log.error({
                title: 'beforeLoad',
                details: e
            });
        }
    }

    return {
        beforeLoad: beforeLoad
    };
});
