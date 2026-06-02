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
            var suiteletScriptId = scriptObj.getParameter({ name: 'custscript_zmt_so_ticket_sl_scriptid' }) || 'customscript_sl_print_etiquetas';
            var suiteletDeployId = scriptObj.getParameter({ name: 'custscript_zmt_so_ticket_sl_deployid' }) || 'customdeploy_sl_print_etiquetas';

            var fldScriptId = form.addField({
                id: 'custpage_zmt_so_ticket_sl_scriptid',
                label: 'SL Script Id',
                type: serverWidget.FieldType.TEXT
            });
            fldScriptId.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
            fldScriptId.defaultValue = suiteletScriptId;

            var fldDeployId = form.addField({
                id: 'custpage_zmt_so_ticket_sl_deployid',
                label: 'SL Deploy Id',
                type: serverWidget.FieldType.TEXT
            });
            fldDeployId.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
            fldDeployId.defaultValue = suiteletDeployId;

            form.clientScriptModulePath = './SalesOrderTicket_CS.js';
            form.addButton({
                id: 'custpage_zmt_btn_imprimir_ticket',
                label: 'Imprimir Ticket',
                functionName: 'openSalesOrderTicketModal'
            });
        } catch (e) {
            log.error({
                title: 'SalesOrderTicket_UE.beforeLoad',
                details: e
            });
        }
    }

    return {
        beforeLoad: beforeLoad
    };
});
