/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/render', 'N/record', 'N/xml', 'N/log', 'N/search'], (render, record, xml, log, search) => {

    const onRequest = (scriptContext) => {
        const { response } = scriptContext;

        try {
            const recordId = scriptContext.request.parameters.id;

            const objRecord = record.load({
                type: record.Type.INVOICE,
                id: recordId
            });

            const renderer = render.create();
            renderer.addRecord({ templateName: 'record', record: objRecord });

            const itemsHtml = getItemsHtml(objRecord);



            const clienteId = objRecord.getValue({ fieldId: 'entity' });
            const subsidiariaId = objRecord.getValue({ fieldId: 'subsidiary' });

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

            const clienteNombreRaw = objRecord.getText({ fieldId: 'entity' }) || '';
            const clienteNombre = clienteNombreRaw.replace(/^\d+\s*/, '');
            const clienteDireccion = recCliente.getValue({ fieldId: 'defaultaddress' }) || '';
            const clienteNit = recCliente.getValue({ fieldId: 'custentity_mx_rfc' }) || '';

            // Factura
            const facturaNumero = objRecord.getValue({ fieldId: 'tranid' }) || '';
            const facturaFecha = objRecord.getText({ fieldId: 'trandate' }) || '';

            // Consignado (Subsidiaria)
            const consignadoNombre = recSubsidiaria.getValue({ fieldId: 'legalname' }) || recSubsidiaria.getValue({ fieldId: 'name' }) || '';
            const consignadoDireccion = recSubsidiaria.getText({ fieldId: 'mainaddress_text' }) || '';
            log.debug("consignadoDireccion", consignadoDireccion)

            const consignadoNite = obtenerRegistroFiscalSubsidiaria(subsidiariaId);



            const logoUrl = 'https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=67107&amp;c=11081497_SB1&amp;h=xCtoNC3x6O1w0garQNNQ5HeqJgdtXEIv8edN85kYL54ZUkf8';

            renderer.templateContent = `<?xml version="1.0"?>
<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
<pdf>
<head>
    <style type="text/css">
        * { font-family: sans-serif; }
        table { font-size: 8pt; width: 100%; table-layout: fixed; border-collapse: collapse; }
        .title { font-size: 13pt; font-weight: bold; }
        
        .main-table th { 
            border-top: 2px solid black; 
            border-bottom: 2px solid black; 
            padding: 5px 2px; 
            font-size: 7pt;
            font-weight: bold;
        }

        .border-bottom {
            border-bottom: 1pt solid #000000;
        }

        .items-td { padding: 4px 2px; vertical-align: top; font-size: 7pt;  }

        .lote-table { 
            border: 0.5px solid black; 
            width: 60%; 
            margin-top: 2px;
            margin-bottom: 5px;
        }
        .lote-table th { border: 0.5px solid black; background-color: #f0f0f0; font-size: 6pt; padding: 2px; }
        .lote-table td { border: 0.5px solid black; font-size: 6pt; padding: 2px; }
        .total-lote-row { background-color: #f9f9f9; font-weight: bold; }
    </style>

          <macrolist>

          
     <macro id="nlHeader">
    <table class="header-table">
        <tr>
            <td width="20%">
                   <img src="${logoUrl}" style="width: 180px; height: 60px;" />
            </td>
            <td width="50%" class="title">FACTURA COMERCIAL</td>    
        </tr>
    </table>

    <table style="margin-top: -10px;">
        <tr>
            <td width="50%">
                CLIENTE: ${clienteNombre}<br/>
                DIRECCION: ${clienteDireccion}<br/>
                NIT: ${clienteNit}
            </td>
            <td width="50%" align="right">
                   CONSIGNADO: ZERMAT DE NICARAGUA S.A.<br/>
                DIRECCION: SHELL PLAZA EL SOL, 1 1/2 C AL SUR, MANO DERECHA<br/>
                COL. RESIDENCIAL LOS ROBLES<br/>
                CIUDAD DE MANAGUA, NICARAGUA.<br/>
                RUC: J0310000005834
            </td>
        </tr>
    </table>

    <table style="margin-top: 10px;">
        <tr>
            <td width="40%" align="right">
                FACTURA NO: \${record.tranid}<br/>
                FECHA: ${formatDateES(objRecord.getValue('trandate'))}<br/>
                PAG: <pagenumber/> - <totalpages/>
            </td>
        </tr>
    </table>

</macro>



    <macro id="nlFooter">
         <table style="width: 100%; margin-bottom: 5px;">
                <tr>
                    <td align="center" style="border: 1pt solid black; font-weight: bold; font-size: 9pt; padding: 2px;">
                        ULTIMA LINEA
                    </td>
                </tr>
            </table>
   <table style="width: 100%; margin-top: 10px; border-collapse: collapse;">
    <tr>
        <td align="right" style="font-size: 7.5pt; font-weight: bold; width: 75%; padding-right: 10px;">
            SUB-TOTAL VALOR E.X.W. CD. DE MEXICO, MEXICO
        </td>
        <td align="right" style="font-size: 8pt; font-weight: bold; width: 25%;">
           $${formatCurrency(objRecord.getValue('subtotal'))}
        </td>
    </tr>
    <tr>
        <td align="right" style="font-size: 7pt; font-style: italic; padding-right: 10px;">
            (${objRecord.getValue('custbody_monto_letra_es_sub' || '')})
        </td>
        <td></td>
    </tr>
    <tr style="margin-top: 5px;">
        <td align="right" style="font-size: 7.5pt; font-weight: bold; padding-right: 10px;">
            TOTAL VALOR E.X.W. CD. DE MEXICO, MEXICO
        </td>
        <td align="right" style="font-size: 8pt; font-weight: bold;">
           $${formatCurrency(objRecord.getValue('total'))}
        </td>
    </tr>
    <tr>
        <td align="right" style="font-size: 7pt; font-style: italic; padding-right: 10px;">
            (${objRecord.getValue('custbody_monto_letra_es' || '')})
        </td>
        <td></td>
    </tr>
</table>

<table style="width: 100%; margin-top: 30px;">
    <tr>
        <td style="font-size: 8pt; line-height: 12.5;">
            FABRICANTE: ZERMAT INTERNACIONAL S.A DE C.V (MEXICO)<br/>
            &#160; &#160;&#160; &#160;&#160; &#160;&#160; &#160;&#160; &#160; &#160; &#160;&#160; &#160;&#160; &#160;&#160; &#160;&#160; &#160;R.F.C.: ZIN-870316-GL0
        </td>
    </tr>
</table>

<table style="width: 100%; margin-top: 10px;">
    <tr>
        <td align="center" style="font-size: 7.5pt;">
            ZIN-870316-GL0 &nbsp; Lazaro Cardenas #47 Col. San Jeronimo Tepetlacalco, Tlalnepantla de Baz, Estado de Mexico, Mexico. C.P. 54090
        </td>
    </tr>
    <tr>
        <td align="center" style="font-size: 7.5pt;">
            Tel: 50895600 / 50895670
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
    

    <table class="main-table" style="margin-top: 20px;">
        <thead>
            <tr>
                <th width="8%" align="center">CODIGO</th>
                <th width="8%" align="center">CANTIDAD</th>
                <th width="12%" align="center">REGISTRO</th>
                <th width="19%" align="center">DESCRIPCION</th>
                <th width="9%" align="center">U/E</th>
                <th width="11%" align="center">PRESENTACION</th>
                <th align="center" width="15%">PRECIO<br/>$USD/UNID.</th>
                <th align="center" width="18%">COSTO C.I.F.<br/>CD.MEX.MEXICO</th>
            </tr>
        </thead>
        <tbody>
            ${itemsHtml}
        </tbody>
    </table>
</body>
</pdf>`;

            const pdfFile = renderer.renderAsPdf();
            response.writeFile({ file: pdfFile, isInline: true });

        } catch (e) {
            log.error('Error al generar PDF', e);
            response.write('Error: ' + e.message);
        }
    };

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


    function getItemsHtml(rec) {
        let html = '';
        const count = rec.getLineCount({ sublistId: 'item' });

        for (let i = 0; i < count; i++) {
            const itemId = rec.getSublistValue({
                sublistId: 'item',
                fieldId: 'item',
                line: i
            });

            const codigo = safeXml(
                rec.getSublistText({
                    sublistId: 'item',
                    fieldId: 'item',
                    line: i
                })
            );

            const cantidad = rec.getSublistValue({
                sublistId: 'item',
                fieldId: 'quantity',
                line: i
            }) || 0;

            const descripcion = safeXml(
                rec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'description',
                    line: i
                })
            );

            const unidades = rec.getSublistValue({
                sublistId: 'item',
                fieldId: 'units_display',
                line: i
            }) || 0;

            const presentacion = safeXml(
                rec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'custcol_presentacion',
                    line: i
                })
            );

            const precio = rec.getSublistValue({
                sublistId: 'item',
                fieldId: 'rate',
                line: i
            }) || 0;

            const importe = rec.getSublistValue({
                sublistId: 'item',
                fieldId: 'amount',
                line: i
            }) || 0;

            // =====================================
            // COMERCIO INTERNACIONAL
            // =====================================
            let registro = '';
            let envase = '';

            if (itemId) {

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
                            name: 'custrecord_zi_item_envasepais'
                        })
                    ]
                });

                comercioSearch.run().each((result) => {

                    registro = safeXml(
                        result.getValue({
                            name: 'custrecord_zi_item_regsanpais'
                        }) || ''
                    );

                    envase = safeXml(
                        result.getValue({
                            name: 'custrecord_zi_item_envasepais'
                        }) || ''
                    );

                    return false;
                });
            }

            const lotesHtml = getLotesSubTable(rec, i, cantidad);
            const rowClass = !lotesHtml ? 'class="border-bottom"' : '';

            html += `<tr ${rowClass}>
                <td class="items-td" align="center">${codigo}</td>
                <td class="items-td" align="center">${cantidad}</td>
                <td class="items-td" align="center">${registro}</td>
                <td class="items-td" align="center">${descripcion}</td>
                <td class="items-td" align="center">${unidades}</td>
                <td class="items-td" align="center">${envase}</td>
                <td class="items-td" align="center">$${formatCurrency(precio)}</td>
                <td class="items-td" align="center">$${formatCurrency(importe)}</td>
            </tr>`;

            if (lotesHtml) {
                html += `<tr>
                    <td colspan="3" class="border-bottom"></td>
                    <td colspan="5" align="right" class="border-bottom">
                        ${lotesHtml}
                    </td>
                </tr>`;
            }
        }
        return html;
    }

    function getLotesSubTable(rec, line, totalCantidadArticulo) {
        try {
            const invDetail = rec.getSublistSubrecord({
                sublistId: 'item',
                fieldId: 'inventorydetail',
                line: line
            });

            if (!invDetail) return '';

            const count = invDetail.getLineCount({ sublistId: 'inventoryassignment' });
            if (count === 0) return '';

            let rows = '';
            let sumaLotes = 0;

            for (let i = 0; i < count; i++) {

                const qty = invDetail.getSublistValue({
                    sublistId: 'inventoryassignment',
                    fieldId: 'quantity',
                    line: i
                });

                const lote = invDetail.getSublistText({
                    sublistId: 'inventoryassignment',
                    fieldId: 'issueinventorynumber',
                    line: i
                }) || invDetail.getSublistText({
                    sublistId: 'inventoryassignment',
                    fieldId: 'receiptinventorynumber',
                    line: i
                });

                const fechaRaw = invDetail.getSublistValue({
                    sublistId: 'inventoryassignment',
                    fieldId: 'expirationdate',
                    line: i
                });

                const fecha = formatDateES(fechaRaw);

                sumaLotes += parseFloat(qty || 0);

                rows += `<tr>
                <td align="center">${qty}</td>
                <td align="center">${safeXml(lote)}</td>
                <td align="center">${fecha}</td>
            </tr>`;
            }

            return `<table class="lote-table" align="right">
            <thead>
                <tr>
                    <th align="center">CANTIDAD</th>
                    <th align="center">LOTE</th>
                    <th align="center">FECHA VENCIMIENTO</th>
                </tr>
            </thead>
            <tbody>
                ${rows}
                <tr class="total-lote-row">
                    <td align="center">${sumaLotes}</td>
                    <td align="center" colspan="2">TOTAL</td>
                </tr>
            </tbody>
        </table>`;

        } catch (e) {
            return '';
        }
    }
    function safeXml(text) {
        if (!text) return '';
        return xml.escape({ xmlText: text.toString() });
    }


    function formatDateES(dateValue) {
        if (!dateValue) return '';

        const date = new Date(dateValue);
        const day = ('0' + date.getDate()).slice(-2);

        const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

        return `${day}-${months[date.getMonth()]}-${date.getFullYear()}`;
    }

    function formatCurrency(value) {
        if (!value) return "0.00";
        return parseFloat(value).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
    }

    return { onRequest };
});