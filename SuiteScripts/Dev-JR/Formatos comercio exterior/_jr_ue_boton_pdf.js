/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/url', 'N/log', 'N/search'], (url, log, search) => {

    const beforeLoad = (context) => {

        try {

            // ==========================================
            // SOLO EN MODO VIEW
            // ==========================================
            if (context.type !== context.UserEventType.VIEW) return;

            const form = context.form;
            const rec = context.newRecord;

            // ==========================================
            // OBTENER CLIENTE
            // ==========================================
            const customerId = rec.getValue({
                fieldId: 'entity'
            });

            log.debug('customerId', customerId);

            if (!customerId) {

                log.debug(
                    'SIN_CLIENTE',
                    'La transacción no tiene cliente.'
                );

                return;
            }

            // ==========================================
            // OBTENER PAÍS DE FACTURACIÓN
            // ==========================================
            let paisOriginal = '';

            const customerLookup = search.lookupFields({
                type: search.Type.CUSTOMER,
                id: customerId,
                columns: ['billcountry']
            });

            paisOriginal =
                customerLookup.billcountry &&
                customerLookup.billcountry.length > 0
                    ? customerLookup.billcountry[0].text
                    : '';

            log.debug('paisOriginal', paisOriginal);

            if (!paisOriginal) {

                log.debug(
                    'SIN_PAIS',
                    'El cliente no tiene país de facturación.'
                );

                return;
            }

            // ==========================================
            // NORMALIZAR PARA VALIDACIONES
            // ==========================================
            const pais = paisOriginal.toLowerCase();

            // ==========================================
            // CONFIGURACIÓN
            // ==========================================
            let scriptId = '';
            let deploymentId = '';
            let nombreBoton = 'Imprimir Factura PDF';

            // ==========================================
            // BOLIVIA
            // ==========================================
            if (pais.includes('bolivia')) {

                scriptId = 'customscript_sl_factura_pdf_bol';
                deploymentId = 'customdeploy_sl_factura_pdf_bol';
                nombreBoton = 'Imprimir Factura Bolivia PDF';

            }

            // ==========================================
            // COSTA RICA
            // ==========================================
            else if (pais.includes('costa rica')) {

                scriptId = 'customscript_sl_factura_pdf_cr';
                deploymentId = 'customdeploy_sl_factura_pdf_cr';
                nombreBoton = 'Imprimir Factura Costa Rica PDF';

            }

            // ==========================================
            // NICARAGUA
            // ==========================================
            else if (pais.includes('nicaragua')) {

                scriptId = 'customscript_sl_factura_pdf_nr';
                deploymentId = 'customdeploy_sl_factura_pdf_nr';
                nombreBoton = 'Imprimir Factura Nicaragua PDF';

            }

            // ==========================================
            // PANAMÁ
            // ==========================================
            else if (
                pais.includes('panama') ||
                pais.includes('panamá')
            ) {

                scriptId = 'customscript_sl_factura_pdf_pn';
                deploymentId = 'customdeploy_sl_factura_pdf_pn';
                nombreBoton = 'Imprimir Factura Panamá PDF';

            }

            // ==========================================
            // USA
            // ==========================================
            else if (
                pais.includes('united states') ||
                pais.includes('usa') ||
                pais.includes('estados unidos')
            ) {

                scriptId = 'customscript_sl_factura_pdf_usa';
                deploymentId = 'customdeploy_sl_factura_pdf_usa';
                nombreBoton = 'Imprimir Factura USA PDF';

            }

            // ==========================================
            // LOG CONFIGURACIÓN
            // ==========================================
            log.debug(
                'CONFIGURACION_PDF',
                `País: ${paisOriginal} | Script: ${scriptId}`
            );

            // ==========================================
            // VALIDAR CONFIGURACIÓN
            // ==========================================
            if (!scriptId || !deploymentId) {

                log.debug(
                    'CONFIGURACION_INVALIDA',
                    `No existe configuración para el país: ${paisOriginal}`
                );

                return;
            }

            // ==========================================
            // GENERAR URL DEL SUITELET
            // ==========================================
            const suiteletUrl = url.resolveScript({
                scriptId: scriptId,
                deploymentId: deploymentId,
                params: {
                    id: rec.id
                }
            });

            log.debug('suiteletUrl', suiteletUrl);

            // ==========================================
            // AGREGAR BOTÓN
            // ==========================================
            form.addButton({
                id: 'custpage_btn_pdf',
                label: nombreBoton,
                functionName: `window.open('${suiteletUrl}', '_blank')`
            });

        } catch (e) {

            log.error({
                title: 'ERROR beforeLoad',
                details: e
            });

        }

    };

    return {
        beforeLoad
    };

});