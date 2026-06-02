/**
 * @NApiVersion 2.x
 * @NScriptType ClientScript
 */
define(['N/currentRecord', 'N/url'], function(currentRecord, url) {

    function pageInit(context) {
        return true;
    }

    function printInvoiceByCountry() {

        var rec = currentRecord.get();

        var suiteletUrl = url.resolveScript({
            scriptId: 'customscriptscript3447',
            deploymentId: 'customdeploy1',
            params: {
                recid: rec.id
            }
        });

        window.open(suiteletUrl, '_blank');
    }

    return {
        pageInit: pageInit,
        printInvoiceByCountry: printInvoiceByCountry
    };
});