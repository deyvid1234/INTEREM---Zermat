/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define([], () => {

    const beforeLoad = (context) => {

        if (context.type !== context.UserEventType.VIEW) {
            return;
        }

        const form = context.form;

        form.clientScriptModulePath = './ZERMAT_CS_Print_By_Country.js';

        form.addButton({
            id: 'custpage_print_invoice_country',
            label: 'Imprimir Factura por País',
            functionName: 'printInvoiceByCountry'
        });
    };

    return {
        beforeLoad
    };
});