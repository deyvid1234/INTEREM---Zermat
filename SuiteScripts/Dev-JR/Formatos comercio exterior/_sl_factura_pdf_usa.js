/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/render', 'N/record', 'N/log', 'N/search'], (render, record, log, search) => {

    const obtenerRegistroFiscalSubsidiaria = (subsidiaryId) => {
        try {
            let taxNumber = '';

            const subsidiarySearchObj = search.create({
                type: 'subsidiary',
                filters: [
                    ['internalid', 'anyof', subsidiaryId]
                ],
                columns: [
                    search.createColumn({ name: 'taxregistrationnumber', label: 'Número de registro fiscal' })
                ]
            });

            const searchResultCount = subsidiarySearchObj.runPaged().count;
            log.debug('subsidiarySearchObj result count', searchResultCount);

            subsidiarySearchObj.run().each((result) => {
                taxNumber = result.getValue({ name: 'taxregistrationnumber' }) || '';
                return false;
            });

            return taxNumber;

        } catch (e) {
            log.error('Error en obtenerRegistroFiscalSubsidiaria', e.message);
            return '';
        }
    };


    function formatDateES(dateValue) {
        if (!dateValue) return '';
        const date = new Date(dateValue);
        const day = ('0' + date.getDate()).slice(-2);
        const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
        return `${day}-${months[date.getMonth()]}-${date.getFullYear()}`;
    }

    function escapeXML(val) {
        if (!val) return '';
        return val.toString()
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }



    /**
 * Obtiene las líneas utilizando la API de registro y lookupField para los datos del artículo.
 * @param {Record} transactionRecord - El objeto del registro cargado (ej. scriptContext.newRecord o record.load)
 * @returns {Array} Array de objetos con los datos de cada línea
 */
    function getItemLinesViaRecord(transactionRecord) {

        let lines = [];

        if (!transactionRecord) return lines;

        // 1. Obtener el total de líneas en la sublista de artículos ('item')
        let lineCount = transactionRecord.getLineCount({ sublistId: 'item' });

        // 2. Recorrer cada línea
        for (let i = 0; i < lineCount; i++) {

            // Extraer el ID del artículo de la línea actual
            let itemId = transactionRecord.getSublistValue({
                sublistId: 'item',
                fieldId: 'item',
                line: i
            });

            // Extraer los campos nativos de la línea de la transacción
            let quantity = transactionRecord.getSublistValue({
                sublistId: 'item',
                fieldId: 'quantity',
                line: i
            });

            let description = transactionRecord.getSublistValue({
                sublistId: 'item',
                fieldId: 'description',
                line: i
            });

            let units = transactionRecord.getSublistValue({
                sublistId: 'item',
                fieldId: 'units_display',
                line: i
            });

            let rate = transactionRecord.getSublistValue({
                sublistId: 'item',
                fieldId: 'rate',
                line: i
            });

            let amount = transactionRecord.getSublistValue({
                sublistId: 'item',
                fieldId: 'amount',
                line: i
            });

            // Variables para los campos del maestro de artículos
            let itemidField = '';
            let displayNameField = '';
            let fraccionArancelaria = '';
            let envasePais = '';
            let contenidoPais = '';

            // 3. Si la línea tiene un artículo válido, hacemos el lookupField
            if (itemId) {

                try {

                    // =========================
                    // LOOKUP DEL ITEM
                    // =========================
                    let itemLookup = search.lookupFields({
                        type: search.Type.ITEM,
                        id: itemId,
                        columns: ['itemid', 'displayname']
                    });

                    itemidField = itemLookup.itemid || '';
                    displayNameField = itemLookup.displayname || '';

                    // =========================
                    // BUSQUEDA COMERCIO INTERNACIONAL
                    // =========================
                    const comercioSearch = search.create({
                        type: 'customrecord_int_comerciointernacional',
                        filters: [
                            ['custrecord_zi_int_item', 'anyof', itemId]
                        ],
                        columns: [
                            search.createColumn({
                                name: 'custrecord_zi_item_fraccaranpais'
                            }),
                            search.createColumn({
                                name: 'custrecord_zi_item_envasepais'
                            }),
                            search.createColumn({
                                name: "custrecord_zi_item_contenidopais"
                            })

                        ]
                    });

                    comercioSearch.run().each((result) => {

                        fraccionArancelaria =
                            result.getValue({
                                name: 'custrecord_zi_item_fraccaranpais'
                            }) || '';

                        envasePais =
                            result.getValue({
                                name: 'custrecord_zi_item_envasepais'
                            }) || '';
                        contenidoPais =
                            result.getValue({
                                name: 'custrecord_zi_item_contenidopais'
                            }) || '';

                        return false;
                    });

                } catch (e) {

                    log.error({
                        title: 'Error en lookup de artículo línea ' + i,
                        details: e.message
                    });

                }
            }

            // 4. Empujamos el objeto al array
            lines.push({
                itemId: itemidField,
                displayName: displayNameField,
                quantity: quantity,
                description: description,
                units: units,
                rate: rate,
                amount: amount,
                fraccionArancelaria: fraccionArancelaria,
                envasePais: envasePais,
                contenidoPais: contenidoPais

            });
        }

        return lines;
    }



    function formatCurrency(value) {
        if (!value) return "0.00";
        return parseFloat(value).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
    }


    /**
     * Función que ejecuta tu búsqueda de cliente filtrando por el ID actual
     * para extraer campos de la dirección de facturación (billingAddress).
     */
    const obtenerDireccionFacturacionCliente = (clienteId) => {
        const resultado = { addressee: '', city: '', country: '' };
        try {
            const customerSearchObj = search.create({
                type: 'customer',
                filters: [
                    ['internalid', 'anyof', clienteId]
                ],
                columns: [
                    search.createColumn({ name: 'addressee', join: 'billingAddress', label: 'Destinatario' }),
                    search.createColumn({ name: 'city', join: 'billingAddress', label: 'Ciudad' }),
                    search.createColumn({ name: 'country', join: 'billingAddress', label: 'País' })
                ]
            });

            customerSearchObj.run().each((result) => {
                resultado.addressee = result.getValue({ name: 'addressee', join: 'billingAddress' }) || '';
                resultado.city = result.getValue({ name: 'city', join: 'billingAddress' }) || '';
                resultado.country = result.getText({ name: 'country', join: 'billingAddress' }) || ''; // Usamos getText para obtener el nombre del país y no el ID de dos letras
                return false; // Solo requerimos el primer registro
            });

        } catch (e) {
            log.error('Error en obtenerDireccionFacturacionCliente', e.message);
        }
        return resultado;
    };


    return {
        onRequest: (scriptContext) => {
            try {

                const request = scriptContext.request;
                const response = scriptContext.response;

                const renderer = render.create();
                const logoUrl = 'https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=67107&amp;c=11081497_SB1&amp;h=xCtoNC3x6O1w0garQNNQ5HeqJgdtXEIv8edN85kYL54ZUkf8&amp;fcts=20260426151019&amp;whence=';

                // 1. Obtenemos el ID del registro desde la URL
                const invoiceId = request.parameters.id;
                if (!invoiceId) {
                    response.write('Error: Falta el parámetro "id" en la URL.');
                    return;
                }

                // 2. Cargamos la Factura (Invoice)
                const recInvoice = record.load({
                    type: record.Type.INVOICE,
                    id: invoiceId
                });

                const clienteId = recInvoice.getValue({ fieldId: 'entity' });
                const subsidiariaId = recInvoice.getValue({ fieldId: 'subsidiary' });

                // 3. Cargamos los datos del Cliente (Customer)
                const recCliente = record.load({
                    type: record.Type.CUSTOMER,
                    id: clienteId
                });


                // 4. Cargamos los datos de la Subsidiaria (Subsidiary)
                const recSubsidiaria = record.load({
                    type: record.Type.SUBSIDIARY,
                    id: subsidiariaId
                });

                // --- 5. EXTRACCIÓN DE VARIABLES DIRECTAS ---
                // Cliente

                const clienteNombreRaw = recInvoice.getText({ fieldId: 'entity' }) || '';
                const clienteNombre = clienteNombreRaw.replace(/^\d+\s*/, '');
                const clienteDireccion = recCliente.getValue({ fieldId: 'defaultaddress' }) || '';
                const clienteNit = recCliente.getValue({ fieldId: 'custentity_mx_rfc' }) || '';
                const phone = recCliente.getValue({ fieldId: 'phone' }) || '';

                // Factura
                const facturaNumero = recInvoice.getValue({ fieldId: 'tranid' }) || '';
                const facturaFecha = recInvoice.getText({ fieldId: 'trandate' }) || '';

                // Consignado (Subsidiaria)
                const consignadoNombre = recSubsidiaria.getValue({ fieldId: 'legalname' }) || recSubsidiaria.getValue({ fieldId: 'name' }) || '';
                const consignadoDireccion = recSubsidiaria.getText({ fieldId: 'mainaddress_text' }) || '';
                log.debug("consignadoDireccion", consignadoDireccion)

                const consignadoNite = obtenerRegistroFiscalSubsidiaria(subsidiariaId);

                const articulosLines = getItemLinesViaRecord(recInvoice);

                const datosFacturacion = obtenerDireccionFacturacionCliente(clienteId);


                const xmlTemplate = `<?xml version="1.0"?>
                <!DOCTYPE pdf PUBLIC "-//big.alltop.com//DTD DATA 7.1//EN" "http://www.big.alltop.com/dtd/pdf7_1.dtd">
                <pdf margin="0.393701in 0.393701in 0.393701in 0.393701in">
                    <head>
                   <style type="text/css">
                            body { 
                                font-family: sans-serif; 
                                font-size: 7.5pt; 
                                font-stretch: condensed;
                                margin: 0;
                                 padding: 0.30in;
                            }
                            table { width: 100%; table-layout: fixed; border-collapse: collapse; }
                            
                            .bold { font-weight: bold; }
                            .header-title { font-size: 13pt; font-weight: bold; text-align: center; margin-bottom: 5px; }
                                  /* Estilos para el Logo y Título */
                            .logo { width: 150px; height: 50px; }
                            .header-container { margin-bottom: 10px; }
                            .table-header-box { 
                                border: 2pt solid black; 
                                margin-top: 15px;
                                vertical-align: middle;
                                text-align: center;
                            }
                      .th-item {
    font-weight: bold;
    font-size: 7pt;
    padding: 4px 3px;
    vertical-align: middle;
    border: none;
}

                     .table-body-box { 
    border: 1pt solid black; 
    margin-top: 3px;
    border-collapse: collapse;
}

.table-body-box tr {
    border-bottom: 0.5pt solid black;
}

.table-body-box tr:last-child {
    border-bottom: none;
}

.td-item { 
    padding: 4px 3px;
    vertical-align: middle;
    border: none;
}
    .table-header-box,
.table-body-box {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
}
                            
                            .page-line { border-bottom: 1pt solid black; width: 50px; display: inline-block; text-align: center; }
                        </style>


<macrolist>

           <macro id="nlHeader">

                 
                    <table class="header-container">
                            <tr>
                                <td align="left" style="vertical-align: top;">
                                    <img src="${logoUrl}" class="logo" />
                                </td>
                            </tr>
                            <tr>
                                <td align="center" style="font-size: 10pt; font-weight: bold; letter-spacing: 2px; padding-top: 10px;">FACTURA COMERCIAL / INVOICE</td>
                            </tr>
                        </table>
                 
                        
                        <table>
                            <tr>
                                <td style="width: 60%; line-height: 110%;">
                                    <span class="bold">CLIENTE / CUSTOMER:</span>${clienteNombre}<br/>
                                    <span class="bold">DIRECCION / ADDRESS:</span>${datosFacturacion.addressee}<br/>
                                    <span class="bold">CIUDAD / CITY:</span>${datosFacturacion.city}<br/>
                                    <span class="bold">PAIS / COUNTRY:</span>${datosFacturacion.country}<br/>
                                    <span class="bold">NUMERO DE TELEFONO / PHONE NUMBER:</span>${phone}<br/>
                                    <span class="bold">TAX ID:</span>${clienteNit}
                                </td>
                                <td style="width: 40%; vertical-align: top;">
                                    <table align="right">
                                        <tr>
                                            <td align="right" class="bold">FACTURA NO./INVOICE NUM.:</td>
                                            <td align="left" style="padding-left:5px;"><span class="page-line">${escapeXML(recInvoice.getValue('tranid'))}</span></td>
                                        </tr>
                                                                                <tr>
                                            <td align="right" class="bold">PAGINA / PAGE:</td>
                                            <td align="left" style="padding-left:5px;"><pagenumber/> - <totalpages/></td>
                                        </tr>
                                        <tr>
                                            <td align="right" class="bold">FECHA / DATE:</td>
                                            <td align="left" style="padding-left:5px;">${formatDateES(recInvoice.getValue('trandate'))}</td>
                                        </tr>
                                        <tr>
                                            <td align="right" class="bold">VIA / WAY:</td>
                                            <td align="left" style="padding-left:5px;">${escapeXML(recInvoice.getText('shipmethod'))}</td>
                                        </tr>
                                          <tr>
                                            <td align="right" class="bold">TERMINOS / TERMS:</td>
                                            <td align="left" style="padding-left:5px;"><span class="page-line">${escapeXML(recInvoice.getText('custbody_mft_sat_incoterm'))}</span></td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                        </table>

                        <div style="margin-top: 10px;">
                            <span class="bold">LUGAR DE ENTREGA / DELIVERY PLACE:</span>ZERMAT USA INC.<br/>
                            <span class="bold">DIRECCION / ADDRESS:</span>WEST T.C. JESTER BLVD 3540<br/>
                            <span class="bold">CIUDAD / CITY:</span> HOUSTON TEXAS, 77018.<br/>
                            <span class="bold">PAIS / COUNTRY:</span> U.S.A.<br/>
                            <span class="bold">NUMERO DE TELEFONO / PHONE NUMBER:</span> (713) 784-2103 AND 476-9139<br/>
                            <span class="bold">TAX ID:</span> 760541779
                        </div>
</macro>


    <macro id="nlFooter">
        <table style="width: 100%; font-family: Courier, monospace; font-size: 7.5pt; margin-bottom: 10px;">
            <tr>
                <td align="center" style="border: 2.5pt solid black; font-weight: bold; font-size: 10pt; padding: 4px; letter-spacing: 2px;">
                    THE LAST LINE
                </td>
            </tr>
        </table>

        <table style="width: 100%; font-family: Courier, monospace; font-size: 7.5pt; border-collapse: collapse;">
            <tr>
                <td align="right" style="width: 70%; padding-right: 15px; padding-bottom: 8px;">
                    ${recInvoice.getValue('custbody_monto_letra_es_sub' || '')}<br/>
                     ${recInvoice.getValue('custbody_monto_letra_en_sub' || '')}
                </td>
                <td align="left" style="width: 12%; vertical-align: bottom; padding-bottom: 8px;">
                    SUBTOTAL
                </td>
                <td align="right" style="width: 18%; border-bottom: 1pt solid black; vertical-align: bottom; font-size: 9pt; padding-bottom: 2px;">
                     $${formatCurrency(recInvoice.getValue('subtotal'))}
                </td>
            </tr>
            <tr><td colspan="3" style="height: 10px;"></td></tr>
            <tr>
                <td align="right" style="padding-right: 15px; padding-bottom: 5px;">
                    ${recInvoice.getValue('custbody_monto_letra_es' || '')}<br/>
                     ${recInvoice.getValue('custbody_monto_letra_en' || '')}
                </td>
                <td align="left" style="vertical-align: bottom; font-weight: bold; font-size: 9pt; padding-bottom: 5px;">
                    TOTAL
                </td>
                <td align="right" style="border-bottom: 1pt solid black; vertical-align: bottom; font-weight: bold; font-size: 10pt; padding-bottom: 2px;">
                    $${formatCurrency(recInvoice.getValue('total'))}
                </td>
            </tr>
        </table>

        <table style="width: 100%; margin-top: 20px;">
            <tr>
                <td align="right" style="font-size: 8pt; font-family: sans-serif;">www.zermat.com.mx</td>
            </tr>
        </table>

        <table style="width: 100%; margin-top: 5px; font-size: 8pt; font-family: sans-serif;">
            <tr>
                <td align="center">
                    ZIN-870316-GL0 Lazaro Cardenas #47 Col. San Jeronimo Tepetlacalco, Tlalnepantla de Baz, Estado de Mexico, Mexico. C.P. 54090
                </td>
            </tr>
            <tr>
                <td align="center">
                    Tel: 50895600 / 50895670
                </td>
            </tr>
        </table>
    </macro>
</macrolist>
                    </head>
                   <body 
                    header="nlHeader"
                    header-height="210pt"
                    footer="nlFooter"
                    footer-height="160pt"
                    padding="0.393701in 0.393701in 0.393701in 0.393701in">  
       
<table class="table-header-box">
    <thead>
        <tr>

            <th class="th-item" style="width:8%;" align="center">CANTIDAD<br/>&#160; &#160;UNIDS</th>
            <th class="th-item" style="width:32%;" align="center">DESCRIPCION<br/> DESCRIPTION</th>
            <th class="th-item" style="width:12%;" align="center">&#160; &#160;ENVASE<br/>CONTAINER</th>
            <th class="th-item" style="width:12%;" align="center">CONTENIDO<br/>&#160;CONTENT</th>
            <th class="th-item" style="width:12%;" align="center">PRECIO UNIDAD<br/>&#160; &#160;UNIT PRICE</th>
            <th class="th-item" style="width:12%;" align="center">TOTAL USD<br/>TOTAL USD</th>
            <th class="th-item" style="width:12%;" align="center">TARIFA<br/>TARIFF</th>

        </tr>
    </thead>
</table>

<table class="table-body-box">
${articulosLines.map(linea => `
   <tr>
        <td class="td-item" style="width: 8%;" align="center">${linea.quantity || '0'}</td>
        <td class="td-item" style="width: 32%;" align="left">${escapeXML(linea.description || '')}</td>
        <td class="td-item" style="width: 12%;" align="center">${escapeXML(linea.envasePais || '')}</td>
        <td class="td-item" style="width: 12%;" align="center">${escapeXML(linea.contenidoPais || '')}</td>
        <td class="td-item" style="width: 12%;" align="center">$${formatCurrency(linea.rate) || '0'}</td>
        <td class="td-item" style="width: 12%;" align="center">$${formatCurrency(linea.amount) || '0'}</td>
        <td class="td-item" style="width: 12%;" align="center">${escapeXML(linea.fraccionArancelaria || '')}</td>
    </tr>
`).join('')}
</table>

                    </body>
                </pdf>`;

                renderer.templateContent = xmlTemplate;
                scriptContext.response.writeFile({
                    file: renderer.renderAsPdf(),
                    isInline: true
                });

            } catch (e) {
                scriptContext.response.write(`Error: ${e.message}`);
            }
        }
    };
});