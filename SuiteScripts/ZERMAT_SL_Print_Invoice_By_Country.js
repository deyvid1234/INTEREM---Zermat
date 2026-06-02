/**
 * @NApiVersion 2.0
 * @NScriptType Suitelet
 */
define(['N/record', 'N/render'], function(record, render) {

    var TEMPLATE_BY_COUNTRY = {
        '1': 'CUSTTMPL_132_11081497_440',
        '3': 'CUSTTMPL_138_11081497_647',
        '4': 'CUSTTMPL_137_11081497_686',
        '5': 'CUSTTMPL_133_11081497_767',
        '6': 'CUSTTMPL_134_11081497_646',
        '7': 'CUSTTMPL_136_11081497_809',
        '8': 'CUSTTMPL_135_11081497_383',
        '9': 'CUSTTMPL_139_11081497_251'
    };

    function onRequest(context) {
        var recId = context.request.parameters.recid;

        if (!recId) {
            context.response.write('No se recibió el ID de la factura.');
            return;
        }

        var invoiceRecord = record.load({
            type: record.Type.INVOICE,
            id: recId
        });

        var countryId = invoiceRecord.getValue({
            fieldId: 'custbody3'
        });

        var templateId = TEMPLATE_BY_COUNTRY[String(countryId)];

        if (!templateId) {
            context.response.write('No existe un PDF configurado para el País de Exportación seleccionado. País ID: ' + countryId);
            return;
        }

        var renderer = render.create();

        renderer.setTemplateByScriptId({
            scriptId: templateId
        });

        renderer.addRecord({
            templateName: 'record',
            record: invoiceRecord
        });

        var pdfFile = renderer.renderAsPdf();

        pdfFile.name = 'Factura_' + invoiceRecord.getValue({
            fieldId: 'tranid'
        }) + '.pdf';

        context.response.writeFile({
            file: pdfFile,
            isInline: true
        });
    }

    return {
        onRequest: onRequest
    };
});