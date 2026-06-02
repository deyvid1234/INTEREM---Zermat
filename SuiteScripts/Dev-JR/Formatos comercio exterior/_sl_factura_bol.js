/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/render', 'N/record', 'N/log', 'N/search'],
    (render, record, log, search) => {

        const onRequest = (context) => {
            try {
                const id = context.request.parameters.id;
                if (!id) throw 'No ID provided';

                const rec = record.load({
                    type: record.Type.INVOICE,
                    id: id
                });

                const xml = getXML(rec);
                const pdf = render.xmlToPdf({ xmlString: xml });

                context.response.writeFile(pdf, true);
            } catch (e) {
                log.error('ERROR', e);
                context.response.write('Error: ' + (e.message || e));
            }
        };

        function escapeXML(val) {
            if (!val) return '';
            return val.toString()
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&apos;');
        }

        function formatCurrency(value) {
            if (!value) return "0.00";
            return parseFloat(value).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
        }

        function getLotes(rec, line) {
            let lotes = [];
            try {
                const invDetail = rec.getSublistSubrecord({
                    sublistId: 'item',
                    fieldId: 'inventorydetail',
                    line: line
                });

                if (!invDetail) return lotes;

                const count = invDetail.getLineCount({ sublistId: 'inventoryassignment' });

                for (let i = 0; i < count; i++) {
                    lotes.push({
                        numero: i + 1,
                        cantidad: invDetail.getSublistValue({
                            sublistId: 'inventoryassignment',
                            fieldId: 'quantity',
                            line: i
                        }),
                        lote: invDetail.getSublistText({
                            sublistId: 'inventoryassignment',
                            fieldId: 'issueinventorynumber',
                            line: i
                        }) || invDetail.getSublistText({
                            sublistId: 'inventoryassignment',
                            fieldId: 'receiptinventorynumber',
                            line: i
                        }),
                        fecha: formatDateES(invDetail.getSublistValue({
                            sublistId: 'inventoryassignment',
                            fieldId: 'expirationdate',
                            line: i
                        }))
                    });
                }
            } catch (e) {
                log.debug('Info', 'Línea sin detalle de inventario: ' + line);
            }
            return lotes;
        }

        function renderLotes(lotes, totalCantidad) {
            if (lotes.length === 0) return '';

            let rows = '';
            lotes.forEach(l => {
                rows += `
            <tr>
                <td align="center" style="border: 0.1mm solid black;">${l.numero}</td>
                <td align="right" style="border: 0.1mm solid black;">${l.cantidad}</td>
                <td align="center" style="border: 0.1mm solid black;">${escapeXML(l.lote)}</td>
                <td align="center" style="border: 0.1mm solid black;">${l.fecha || ''}</td>
            </tr>`;
            });

            return `
        <table style="width: 100%; margin-top: 2px; border-collapse: collapse;">
            <thead>
                <tr style="background-color: #ffffff;">
                    <th align="center" style="border: 0.1mm solid black; font-weight: bold; width: 10%;">#</th>
                    <th align="center" style="border: 0.1mm solid black; font-weight: bold; width: 20%;">CANTIDAD</th>
                    <th align="center" style="border: 0.1mm solid black; font-weight: bold; width: 35%;">LOTE</th>
                    <th align="center" style="border: 0.1mm solid black; font-weight: bold; width: 35%;">FECHA VENCIMIENTO</th>
                </tr>
            </thead>
            <tbody>
                ${rows}
                <tr>
                    <td></td>
                    <td align="right" style="font-weight: bold; border-top: 0.5mm solid black;">${totalCantidad}</td>
                    <td colspan="2" align="left" style="font-weight: bold; padding-left: 10px; border-top: 0.5mm solid black;">TOTAL</td>
                </tr>
            </tbody>
        </table>`;
        }

        function getXML(rec) {

            const customerId = rec.getValue('entity');
            const clienteNombreRaw = rec.getText({ fieldId: 'entity' }) || '';
            const clienteNombre = clienteNombreRaw.replace(/^\d+\s*/, '');

            let customerRFC = '';
            let customerPhone = '';

            if (customerId) {

                const customerData = search.lookupFields({
                    type: search.Type.CUSTOMER,
                    id: customerId,
                    columns: [
                        'custentity_mx_rfc',
                        'phone'
                    ]
                });

                customerRFC = customerData.custentity_mx_rfc || '';
                customerPhone = customerData.phone || '';
            }
            log.debug("customerRFC", customerRFC)
            log.debug("customerPhone", customerPhone)

            let itemsHtml = '';
            const count = rec.getLineCount({ sublistId: 'item' });

            for (let i = 0; i < count; i++) {
                const codigo = escapeXML(rec.getSublistText({ sublistId: 'item', fieldId: 'item', line: i }));
                const cantidad = rec.getSublistValue({ sublistId: 'item', fieldId: 'quantity', line: i }) || 0;
                const descripcion = escapeXML(rec.getSublistValue({ sublistId: 'item', fieldId: 'description', line: i }));
                const itemId = rec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'item',
                    line: i
                });

                let fraccion = '';

                if (itemId) {

                    try {

                        const comercioSearch = search.create({
                            type: 'customrecord_int_comerciointernacional',
                            filters: [
                                ['custrecord_zi_int_item', 'anyof', itemId]
                            ],
                            columns: [
                                search.createColumn({
                                    name: 'custrecord_zi_item_fraccaranpais'
                                })
                            ]
                        });

                        comercioSearch.run().each((result) => {

                            fraccion = escapeXML(
                                result.getValue({
                                    name: 'custrecord_zi_item_fraccaranpais'
                                })
                            ) || '';

                            return false;
                        });

                    } catch (e) {

                        log.error({
                            title: 'Error obteniendo fracción arancelaria línea ' + i,
                            details: e
                        });

                    }
                } 
                const precio = rec.getSublistValue({ sublistId: 'item', fieldId: 'rate', line: i }) || 0;
                const importe = rec.getSublistValue({ sublistId: 'item', fieldId: 'amount', line: i }) || 0;

                const lotes = getLotes(rec, i);
                const lotesHTML = renderLotes(lotes, cantidad);

                itemsHtml += `
            <tr style="border-top: 1px solid black;">
                <td align="center">${codigo}</td>
                <td align="center">${cantidad}</td>
                <td align="center">${descripcion}</td>
                <td align="center">${fraccion}</td>
                <td align="center">$${formatCurrency(precio)}</td>
                <td align="center">$${formatCurrency(importe)}</td>
            </tr>`;

                if (lotesHTML) {
                    itemsHtml += `
                <tr>
                    <td colspan="3"></td> 
                    <td colspan="3" style="padding-bottom: 10px;">
                        ${lotesHTML}
                    </td>
                </tr>`;
                }
            }

            return `<?xml version="1.0"?>
<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
<pdf margin="0.393701in 0.393701in 0.393701in 0.393701in">
<head>
    <style>
        body { font-family: sans-serif; font-size: 8pt; }
        .header-table b { font-size: 9pt; }
        .main-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        .main-table th { border-bottom: 1px solid black; border-top: 1px solid black; font-weight: bold; padding: 4px; }
        .main-table td { padding: 4px; vertical-align: top; }

    </style>

    <macrolist>
<macro id="nlHeader">

    <table width="100%" style="margin-bottom: 10px;">
        <tr>
            <td align="center"
                style="font-size: 14pt; font-weight: bold; letter-spacing: 2px;">
                FACTURA COMERCIAL
            </td>
        </tr>
    </table>

    <table class="header-table"
           width="100%"
           style="padding-bottom: 5px;">
        <tr>
            <td width="60%">
                <b>CLIENTE:</b> ${escapeXML(clienteNombre)}<br/>
                <b>DIRECCION:</b> ${escapeXML(rec.getValue('billaddress'))}<br/>
                <b>RUC / NIT:</b> ${(customerRFC)}<br/>
                <b>TELEFONO:</b> ${(customerPhone)}
            </td>

            <td width="40%" align="right">
                <b>FECHA:</b> ${formatDateES(rec.getValue('trandate'))}<br/>
                <b>FACTURA NO.:</b> ${escapeXML(rec.getValue('tranid'))}<br/>
                <b>NO. DE PAGINA:</b>
                <u>
                    <pagenumber/> - <totalpages/>
                </u>           
            </td>
        </tr>
    </table>

</macro>

        <macro id="nlFooter">
            <table style="width: 100%; margin-bottom: 5px;">
                <tr>
                    <td align="center" style="border: 1.5pt solid black; font-weight: bold; font-size: 9pt; padding: 2px;">
                        ULTIMA LINEA
                    </td>
                </tr>
            </table>

            <table style="width: 100%; border-collapse: collapse;">
                <tr>
                    <td width="55%" style="font-size: 7pt; vertical-align: top;">
                        <b>DECLARACION JURADA:</b><br/>
                        DECLARAMOS QUE LA INFORMACION CONSIGNADA EN ESTE DOCUMENTO ES REAL Y PRECISA
                    </td>
                    <td width="45%" align="right">
                        <table width="100%">
                            <tr>
                                <td align="right" style="font-size: 8pt;">SUB-TOTAL VALOR C.I.F. CD. DE MEXICO, MEXICO</td>
                                <td align="right" style="font-size: 8pt; font-weight: bold; width: 100px;">$${formatCurrency(rec.getValue('subtotal'))}</td>
                            </tr>
                            <tr>
                                <td colspan="2" align="right" style="font-size: 7pt; font-style: italic; padding-bottom: 5px;">
                                    ${escapeXML(rec.getValue('custbody_monto_letra_es_sub') || '')}
                                </td>
                            </tr>
                            <tr>
                                <td align="right" style="font-size: 8pt; border-top: 0.5pt solid black; padding-top: 5px;">TOTAL VALOR C.I.F. CD. DE MEXICO, MEXICO</td>
                                <td align="right" style="font-size: 8pt; font-weight: bold; border-top: 0.5pt solid black; padding-top: 5px;">$${formatCurrency(rec.getValue('total'))}</td>
                            </tr>
                            <tr>
                                <td colspan="2" align="right" style="font-size: 7pt; font-style: italic;">
                                    ${escapeXML(rec.getValue('custbody_monto_letra_es') || '')}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>

            <table style="width: 100%; margin-top: 10px;">
                <tr>
                    <td style="font-size: 7pt; border-top: 0.5pt solid black; width: 250px;">
                        DEPARTAMENTO DE EXPORTACIONES<br/>
                        ZERMAT INTERNACIONAL S.A. DE C.V.<br/>
                        R.F.C.: ZIN-870316-GL0
                    </td>
                    <td align="right" style="vertical-align: bottom; font-size: 8pt;">
                        PAGINA: <pagenumber/> - <totalpages/>
                    </td>
                </tr>
            </table>
        </macro>
    </macrolist>
</head>
<body 
    header="nlHeader"
    header-height="100pt"
    footer="nlFooter"
    footer-height="160pt"
    padding="0.393701in 0.393701in 0.393701in 0.393701in">

    <table class="main-table">
        <thead>
            <tr>
                <th align="center">CODIGO</th>
                <th align="center">CANTIDAD</th>
                <th align="center">DESCRIPCION</th>
                <th align="center">FRACCION</th>
                <th align="center" width="100">PRECIO<br/>$USD/UNID.</th>
                <th align="center" width="120">COSTO C.I.F.<br/>CD.MEX.MEXICO</th>
            </tr>
        </thead>
        <tbody>
            ${itemsHtml}
        </tbody>
    </table>
</body>
</pdf>`;
        }

        function formatDateES(dateValue) {
            if (!dateValue) return '';
            const date = new Date(dateValue);
            const day = ('0' + date.getDate()).slice(-2);
            const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
            return `${day}-${months[date.getMonth()]}-${date.getFullYear()}`;
        }

        return { onRequest };
    });