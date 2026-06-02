/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(['N/log', 'N/runtime', 'N/ui/serverWidget'], function(log, runtime, serverWidget) {
    function beforeLoad(context) {
        try {
            if (!context || context.type !== context.UserEventType.VIEW) {
                return;
            }

            var form = context.form;
            if (!form) {
                return;
            }

            var scriptObj = runtime.getCurrentScript();
            var suiteletScriptId = scriptObj.getParameter({ name: 'custscript_zmt_wo_sl_scriptid' }) || 'customscript_sl_print_etiquetas';
            var suiteletDeployId = scriptObj.getParameter({ name: 'custscript_zmt_wo_sl_deployid' }) || 'customdeploy_sl_print_etiquetas';

            var fldScriptId = form.addField({
                id: 'custpage_zmt_wo_sl_scriptid',
                label: 'SL Script Id',
                type: serverWidget.FieldType.TEXT
            });
            fldScriptId.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
            fldScriptId.defaultValue = suiteletScriptId;

            var fldDeployId = form.addField({
                id: 'custpage_zmt_wo_sl_deployid',
                label: 'SL Deploy Id',
                type: serverWidget.FieldType.TEXT
            });
            fldDeployId.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
            fldDeployId.defaultValue = suiteletDeployId;

            form.clientScriptModulePath = './WorkOrderEtiquetaPT_CS.js';
            form.addButton({
                id: 'custpage_zmt_btn_imprimir_hoja_pt',
                label: 'Imprimir Hoja Identificación PT',
                functionName: 'printHojaIdentificacionPT'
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
