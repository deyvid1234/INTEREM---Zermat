/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/render', 'N/record', 'N/search'], (render, record, search) => {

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

    // Si viene como string DD/MM/YYYY
    if (typeof dateValue === 'string' && dateValue.includes('/')) {

        const parts = dateValue.split('/');

        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const year = parseInt(parts[2], 10);

        const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

        return `${('0' + day).slice(-2)}-${months[month]}-${year}`;
    }

    // Fallback por si viene Date
    const date = new Date(dateValue);

    const day = ('0' + date.getDate()).slice(-2);

    const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

    return `${day}-${months[date.getMonth()]}-${date.getFullYear()}`;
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
            let registroSanitario = '';
            let fraccionArancelaria = '';

            // 3. Si la línea tiene un artículo válido, hacemos el lookupField
            if (itemId) {

                try {

                    // =====================================
                    // LOOKUP ARTÍCULO
                    // =====================================
                    let itemLookup = search.lookupFields({
                        type: search.Type.ITEM,
                        id: itemId,
                        columns: ['itemid', 'displayname']
                    });

                    itemidField = itemLookup.itemid || '';
                    displayNameField = itemLookup.displayname || '';

                    // =====================================
                    // BÚSQUEDA COMERCIO INTERNACIONAL
                    // =====================================
                    const comercioSearch = search.create({
                        type: 'customrecord_int_comerciointernacional',
                        filters: [
                            ['custrecord_zi_int_item', 'anyof', itemId]
                        ],
                        columns: [
                            search.createColumn({
                                name: 'custrecord_zi_item_regsanpais'
                            }),
                            search.createColumn({
                                name: 'custrecord_zi_item_fraccaranpais'
                            })
                        ]
                    });

                    comercioSearch.run().each((result) => {

                        registroSanitario =
                            result.getValue({
                                name: 'custrecord_zi_item_regsanpais'
                            }) || '';

                        fraccionArancelaria =
                            result.getValue({
                                name: 'custrecord_zi_item_fraccaranpais'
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
                rate: rate,
                amount: amount,
                registroSanitario: registroSanitario,
                fraccionArancelaria: fraccionArancelaria
            });
        }

        return lines;
    }



    function formatCurrency(value) {
        if (!value) return "0.00";
        return parseFloat(value).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
    }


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

                // Factura
                const facturaNumero = recInvoice.getValue({ fieldId: 'tranid' }) || '';
                const facturaFecha = recInvoice.getText({ fieldId: 'trandate' }) || '';
                log.debug("facturaFecha",facturaFecha)
                // Consignado (Subsidiaria)
                const consignadoNombre = recSubsidiaria.getValue({ fieldId: 'legalname' }) || recSubsidiaria.getValue({ fieldId: 'name' }) || '';
                const consignadoDireccion = recSubsidiaria.getText({ fieldId: 'mainaddress_text' }) || '';
                log.debug("consignadoDireccion", consignadoDireccion)

                const consignadoNite = obtenerRegistroFiscalSubsidiaria(subsidiariaId);

                const articulosLines = getItemLinesViaRecord(recInvoice);

                // 6. Plantilla XML con las variables inyectadas directamente de JavaScript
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
                            .logo { width: 150px; height: 50px; }
                            .header-container { margin-bottom: 10px; }
                            .table-header-box { border: 2pt solid black; margin-top: 15px; vertical-align: middle; text-align: center; }
                            .th-item { font-weight: bold; font-size: 7pt; padding: 3px 1px; text-align: center; vertical-align: middle; }
                            .table-body-box { border: 1pt solid black; margin-top: 3px; }
                            .td-item { padding: 2px 3px; border-right: 0.5pt solid black; border-bottom: 0.5pt solid black; vertical-align: middle; }
                            .last-cell { border-right: none; }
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
                                <td align="center" style="font-size: 10pt; font-weight: bold; letter-spacing: 2px; padding-top: 10px;">FACTURA COMERCIAL</td>
                            </tr>
                        </table>
                         
                        <!-- DATOS DEL CLIENTE DIRECTOS -->
                        <table>
                            <tr>
                                <td style="width: 60%; line-height: 110%;">
                                    <span class="bold">CLIENTE:</span> ${clienteNombre}<br/>
                                    <span class="bold">DIRECCION:</span> ${clienteDireccion}<br/>
                                    <span class="bold">NIT:</span> ${clienteNit}
                                </td>
                                <td style="width: 40%; vertical-align: top;">
                                    <table align="right">
                                        <tr>
                                            <td align="right" class="bold">FACTURA NO.:</td>
                                            <td align="left" style="padding-left:5px;">${facturaNumero}</td>
                                        </tr>
                                        <tr>
                                            <td align="right" class="bold">FECHA:</td>
                                            <td align="left" style="padding-left:5px;">${formatDateES(facturaFecha)}</td>
                                        </tr>
                                        <tr>
                                            <td align="right" class="bold">PAG.</td>
                                            <td align="left" style="padding-left:5px;"><span class="page-line"> <pagenumber/> - <totalpages/></span></td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                        </table>

                        <!-- DATOS DE LA SUBSIDIARIA DIRECTOS -->
                        <div style="margin-top: 10px;">
                            <span class="bold">CONSIGNADO:</span>CORPORACION ZERMAT DE COSTA RICA S.A.<br/>
                            <span class="bold">DIRECCION:</span>SAN JOSE, OFICENTRO EJECUTIVO LA SABANA (TORRE 4 PISO 2) C.P. 10108<br/>
                            CIUDAD DE SAN JOSE, COSTA RICA<br/>
                            <span class="bold">NITE:</span>3101233724
                        </div>
                    </macro>


                        <macro id="nlFooter">
                            <!-- Bloque de Totales y Letras -->
                            <table style="width: 100%; margin-top: 10px;">
                                <tr>
                                    <td align="right" style="font-size: 7.5pt; font-weight: bold; width: 80%;">SUB-TOTAL VALOR E.X.W. CD. DE MEXICO, MEXICO</td>
                                    <td align="right" style="font-size: 8pt; font-weight: bold; width: 20%; border-bottom: 1pt solid black;">$${formatCurrency(recInvoice.getValue('subtotal'))}</td>
                                </tr>
                                <tr>
                                    <td align="right" style="font-size: 6.5pt; font-style: italic; padding-bottom: 5px;">(${recInvoice.getValue('custbody_monto_letra_es_sub' || '')})</td>
                                    <td></td>
                                </tr>
                                <tr>
                                    <td align="right" style="font-size: 7.5pt; font-weight: bold;">TOTAL VALOR E.X.W. CD. DE MEXICO, MEXICO</td>
                                    <td align="right" style="font-size: 8pt; font-weight: bold; border-bottom: 1pt solid black;">$${formatCurrency(recInvoice.getValue('total'))}</td>
                                </tr>
                                <tr>
                                    <td align="right" style="font-size: 6.5pt; font-style: italic;">(${recInvoice.getValue('custbody_monto_letra_es' || '')})</td>
                                    <td></td>
                                </tr>
                            </table>

                            <!-- Bloque de Firmas y Sitio Web -->
                            <table style="width: 100%; margin-top: 40px;">
                                <tr>
                                    <td style="width: 40%; font-size: 8pt; vertical-align: top;">
                                        <table style="width: 100%; border-collapse: collapse;">
                                            <tr>
                                                <td style="border-top: 1pt solid black; padding-top: 2px; line-height: 120%;">
                                                    DEPARTAMENTO DE EXPORTACIONES<br/>
                                                    ZERMAT INTERNACIONAL S.A. DE C.V.<br/>
                                                    R.F.C.: ZIN-870316-GL0
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                    <td style="width: 20%;"></td>
                                    <td align="right" style="width: 40%; vertical-align: bottom; font-size: 8pt;">
                                        www.zermat.com.mx
                                    </td>
                                </tr>
                            </table>

                            <!-- Datos de Contacto y Pie de Página -->
                            <table style="width: 100%; margin-top: 15px;">
                                <tr>
                                    <td align="center" style="font-size: 7.5pt; color: black;">
                                        ZIN-870316-GL0 Lazaro Cardenas #47 Col. San Jeronimo Tepetlacalco, Tlalnepantla de Baz, Estado de Mexico, Mexico. C.P. 54090
                                    </td>
                                </tr>
                                <tr>
                                    <td align="center" style="font-size: 7.5pt; padding-top: 2px;">
                                        Tel: 50895600 / 50895670
                                    </td>
                                </tr>
                                <tr>
                                    <td align="right" style="font-size: 7pt; padding-top: 5px; color: #555555;">
                                        F02-PGRCL-07 REV.0
                                    </td>
                                </tr>
                            </table>
                        </macro>
                    </macrolist>
                    </head>
                    
<body 
    header="nlHeader"
    header-height="170pt"
    footer="nlFooter"
    footer-height="160pt"
    padding="0.393701in 0.393701in 0.393701in 0.393701in">      

                        <!-- Estructura de tablas fijas de productos -->
                        <table class="table-header-box">
                            <thead>
                        <tr>
                            <th class="th-item" style="width: 6%;" align="center">CODIGO</th>
                            <th class="th-item" style="width: 5%;" align="center">CANTIDAD</th>
                            <th class="th-item" style="width: 22%;" align="center">DESCRIPCION DEL PRODUCTO</th>
                            <th class="th-item" style="width: 25%;" align="center">NOMBRE DEL REGISTRO</th>
                            <th class="th-item" style="width: 8%;" align="center">No.REGISTRO</th>
                            <th class="th-item" style="width: 10%;" align="center">$USD/UNI.</th>
                            <th class="th-item" style="width: 10%;" align="center">CD. MEX. MEXICO</th>
                            <th class="th-item last-cell" style="width: 10%;" align="center">FRACCION</th>
                        </tr>
                            </thead>
                        </table>

                        <table class="table-body-box">
                           ${articulosLines.map(linea => `
                            <tr>
                                <td class="td-item" style="width: 6%;" align="center">${linea.itemId || ''}</td>
                                <td class="td-item" style="width: 5%;" align="center">${linea.quantity || '0'}</td>
                                <td class="td-item" style="width: 22%;" align="center">${linea.description || ''}</td>
                                <td class="td-item" style="width: 25%;" align="center">${linea.displayName || ''}</td>
                                <td class="td-item" style="width: 8%;" align="center"> ${linea.registroSanitario || ''}</td>
                                <td class="td-item" style="width: 10%;" align="center">$${formatCurrency(linea.rate)}</td>
                                <td class="td-item" style="width: 10%;" align="center">$${formatCurrency(linea.amount)}</td>
                                <td class="td-item last-cell" style="width: 10%;" align="center">${linea.fraccionArancelaria || ''}</td>
                            </tr>
                             `).join('')}
                        </table>
                    </body>
                </pdf>`;

                renderer.templateContent = xmlTemplate;
                response.writeFile({
                    file: renderer.renderAsPdf(),
                    isInline: true
                });

            } catch (e) {
                scriptContext.response.write(`Error: ${e.message}`);
            }
        }
    };
});