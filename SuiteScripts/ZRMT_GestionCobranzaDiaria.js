/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 *
 * Script:  ZRMT_GestionCobranzaDiaria.js
 * Nombre:  Gestion Cobranza Diaria - Zermat Internacional
 * Autor:   NousTech | Version: 3.0
 *
 * Campos validados en busqueda tipo INVOICE (mainline=T):
 *   trandate, tranid, otherrefnum, duedate, amountremaining, amountpaid,
 *   amount, currency (getValue=ID, getText=nombre), terms (getText),
 *   salesrep (getValue=ID, getText=nombre),
 *   customer.internalid, customer.entityid, customer.altname,
 *   customer.custentity_mx_rfc, customer.phone, customer.email
 *
 * Campos validados en busqueda tipo INVOICE (mainline=F, item lines):
 *   internalid, amount, custcol_zrmt_so_familia_dcto
 */
define(['N/ui/serverWidget', 'N/search', 'N/render', 'N/url', 'N/log', 'N/record'],
function(serverWidget, search, render, url, log, record) {

    var FAMILIAS_PPP = ['A','B','C','D','F','Q','U','V','X','Y'];
    var PPP_RATE = 0.05;

    // =========================================================
    // ENTRY POINT
    // =========================================================
    function onRequest(context) {
        var mode = context.request.parameters.mode || '';
        if (context.request.method === 'GET' && mode !== 'pdf') {
            renderForm(context);
        } else if (mode === 'pdf') {
            renderPdf(context);
        } else {
            renderReport(context);
        }
    }

    // =========================================================
    // FORMULARIO DE FILTROS
    // =========================================================
    function renderForm(context) {
        var form = serverWidget.createForm({ title: 'Gestion Cobranza Diaria' });
        var fg = form.addFieldGroup({ id: 'fg_filtros', label: 'Filtros de busqueda' });
        fg.isBorderHidden = false;

        var fCliente = form.addField({
            id: 'custpage_cliente',
            type: serverWidget.FieldType.SELECT,
            label: 'Cliente',
            container: 'fg_filtros'
        });
        fCliente.addSelectOption({ value: '', text: '-- Todos --' });

        var fEjec = form.addField({
            id: 'custpage_ejecutivo',
            type: serverWidget.FieldType.SELECT,
            label: 'Ejecutivo de Credito y Cobranza',
            container: 'fg_filtros'
        });
        fEjec.addSelectOption({ value: '', text: '-- Todos --' });

        var fMoneda = form.addField({
            id: 'custpage_moneda',
            type: serverWidget.FieldType.SELECT,
            label: 'Moneda',
            container: 'fg_filtros'
        });
        fMoneda.addSelectOption({ value: '', text: '-- Todas --' });
        loadCurrencyOptions(fMoneda);



        loadClientOptions(fCliente);
        loadSalesRepOptions(fEjec);
        form.addSubmitButton({ label: 'Generar Reporte' });
        context.response.writePage(form);
    }

    // Clientes activos
    function loadClientOptions(field) {
        var s = search.create({
            type: search.Type.CUSTOMER,
            filters: [['isinactive', 'is', 'F']],
            columns: [
                search.createColumn({ name: 'internalid' }),
                search.createColumn({ name: 'entityid' }),
                search.createColumn({ name: 'altname' })
            ]
        });
        var paged = s.runPaged({ pageSize: 1000 });
        paged.pageRanges.forEach(function(pr) {
            paged.fetch({ index: pr.index }).data.forEach(function(r) {
                var id   = r.getValue('internalid');
                var num  = r.getValue('entityid') || '';
                var name = r.getValue('altname')  || '';
                field.addSelectOption({ value: id, text: num + ' - ' + name });
            });
        });
    }

    // Ejecutivos: obtenidos desde facturas (salesrep agrupado)
    function loadSalesRepOptions(field) {
        search.create({
            type: search.Type.INVOICE,
            filters: [
                ['mainline', 'is', 'T'],
                'AND', ['salesrep', 'noneof', '@NONE@'],
                'AND', ['amountremaining', 'greaterthan', '0']
            ],
            columns: [
                search.createColumn({ name: 'salesrep', summary: search.Summary.GROUP })
            ]
        }).run().each(function(r) {
            var id   = r.getValue({ name: 'salesrep', summary: search.Summary.GROUP });
            var name = r.getText({  name: 'salesrep', summary: search.Summary.GROUP });
            if (id) field.addSelectOption({ value: id, text: name || id });
            return true;
        });
    }

    // Monedas usadas en facturas con saldo
    function loadCurrencyOptions(field) {
        search.create({
            type: search.Type.INVOICE,
            filters: [
                ['mainline', 'is', 'T'],
                'AND', ['amountremaining', 'greaterthan', '0']
            ],
            columns: [
                search.createColumn({ name: 'currency', summary: search.Summary.GROUP })
            ]
        }).run().each(function(r) {
            var id   = r.getValue({ name: 'currency', summary: search.Summary.GROUP });
            var name = r.getText({  name: 'currency', summary: search.Summary.GROUP });
            if (id) field.addSelectOption({ value: id, text: name || id });
            return true;
        });
    }

    // Monedas: carga dinámica desde facturas con saldo
    function loadCurrencyOptions(field) {
        var seen = {};
        search.create({
            type: search.Type.INVOICE,
            filters: [
                ['mainline', 'is', 'T'],
                'AND', ['amountremaining', 'greaterthan', '0'],
                'AND', ['voided', 'is', 'F']
            ],
            columns: [
                search.createColumn({ name: 'currency', summary: search.Summary.GROUP })
            ]
        }).run().each(function(r) {
            var id   = r.getValue({ name: 'currency', summary: search.Summary.GROUP });
            var name = r.getText({  name: 'currency', summary: search.Summary.GROUP });
            if (id && !seen[id]) {
                seen[id] = true;
                field.addSelectOption({ value: id, text: name || id });
            }
            return true;
        });
    }

    // =========================================================
    // LEER PARAMETROS
    // =========================================================
    function readParams(context) {
        var p = context.request.parameters;
        return {
            clienteId:   p.custpage_cliente    || p.clienteId   || '',
            ejecutivoId: p.custpage_ejecutivo  || p.ejecutivoId || '',
            monedaId:    p.custpage_moneda     || p.monedaId    || '',
            numCliente:  ''
        };
    }

    // =========================================================
    // REPORTE HTML
    // =========================================================
    function renderReport(context) {
        var filters = readParams(context);
        var data    = getInvoiceData(filters);

        var scriptId = context.request.parameters.script || context.request.parameters.scriptid || '';
        var deployId = context.request.parameters.deploy || context.request.parameters.deploymentid || '';

        var pdfUrl = '';
        try {
            var selfUrl = url.resolveScript({
                scriptId:          scriptId,
                deploymentId:      deployId,
                returnExternalUrl: false
            });
            pdfUrl = selfUrl
                + '&mode=pdf'
                + '&clienteId='   + encodeURIComponent(filters.clienteId)
                + '&ejecutivoId=' + encodeURIComponent(filters.ejecutivoId)
                + '&monedaId='    + encodeURIComponent(filters.monedaId)

        } catch(e) {
            pdfUrl = '?mode=pdf'
                + '&clienteId='   + encodeURIComponent(filters.clienteId)
                + '&ejecutivoId=' + encodeURIComponent(filters.ejecutivoId)
                + '&monedaId='    + encodeURIComponent(filters.monedaId)

        }

        context.response.write(wrapWithLayout(buildReportHTML(data), pdfUrl));
    }

    // =========================================================
    // GENERAR PDF
    // =========================================================
    function renderPdf(context) {
        var filters = readParams(context);
        var data    = getInvoiceData(filters);
        var pdfFile = render.xmlToPdf({ xmlString: buildPdfXml(data) });
        context.response.setHeader({ name: 'Content-Type',        value: 'application/pdf' });
        context.response.setHeader({ name: 'Content-Disposition', value: 'inline; filename="GestionCobranzaDiaria_' + getTodayStr() + '.pdf"' });
        context.response.writeFile({ file: pdfFile, isInline: true });
    }

    // =========================================================
    // OBTENER DATOS - PASO 1: Headers con saldo
    // =========================================================
    function getInvoiceData(filters) {

        // Si hay filtro de ejecutivo: primero obtener los clientes que tienen
        // al menos una factura con ese ejecutivo, luego traer TODAS sus facturas
        var clienteIdsFromEjec = [];
        var ejecutivoNombre    = '';
        if (filters.ejecutivoId) {
            search.create({
                type: search.Type.INVOICE,
                filters: [
                    ['mainline',   'is',    'T'],
                    'AND', ['salesrep', 'anyof', filters.ejecutivoId],
                    'AND', ['voided',   'is',    'F']
                ],
                columns: [
                    search.createColumn({ name: 'entity',   summary: search.Summary.GROUP }),
                    search.createColumn({ name: 'salesrep', summary: search.Summary.GROUP })
                ]
            }).run().each(function(r) {
                var eid = r.getValue({ name: 'entity',   summary: search.Summary.GROUP });
                if (!ejecutivoNombre) {
                    ejecutivoNombre = r.getText({ name: 'salesrep', summary: search.Summary.GROUP }) || '';
                }
                if (eid) clienteIdsFromEjec.push(eid);
                return true;
            });
            // Si no hay clientes para ese ejecutivo, retornar vacío
            if (!clienteIdsFromEjec.length) return {};
        }

        // Filtros para headers (mainline=T) con amountremaining > 0
        var hf = [
            ['mainline',        'is',           'T'],
            'AND', ['amountremaining', 'greaterthan', '0'],
            'AND', ['voided',   'is',           'F']
        ];
        // Si filtramos por ejecutivo, usamos los clientes encontrados
        if (clienteIdsFromEjec.length) hf.push('AND', ['entity', 'anyof', clienteIdsFromEjec]);
        if (filters.clienteId)         hf.push('AND', ['entity',   'anyof',      filters.clienteId]);
        if (filters.monedaId)          hf.push('AND', ['currency', 'anyof',      filters.monedaId]);


        // Solo columnas validadas para busqueda tipo transaction/invoice mainline=T
        var hCols = [
            search.createColumn({ name: 'internalid' }),
            search.createColumn({ name: 'trandate' }),
            search.createColumn({ name: 'tranid' }),
            search.createColumn({ name: 'createdfrom' }),
            search.createColumn({ name: 'duedate' }),
            search.createColumn({ name: 'amountremaining' }),
            search.createColumn({ name: 'amountpaid' }),
            search.createColumn({ name: 'amount' }),
            search.createColumn({ name: 'currency' }),
            search.createColumn({ name: 'terms' }),
            search.createColumn({ name: 'salesrep' }),
            search.createColumn({ name: 'internalid', join: 'customer' }),
            search.createColumn({ name: 'entityid',   join: 'customer' }),
            search.createColumn({ name: 'altname',    join: 'customer' }),
            search.createColumn({ name: 'custentity_mx_rfc',       join: 'customer' }),
            search.createColumn({ name: 'phone', join: 'customer' }),
            search.createColumn({ name: 'email', join: 'customer' })
        ];

        var clientMap  = {};
        var invoiceIds = [];

        // DEBUG: contar resultados antes de iterar
        var debugCount = 0;
        var debugSearch = search.create({
            type: search.Type.INVOICE,
            filters: hf,
            columns: hCols
        });
        var debugPaged = debugSearch.runPaged({ pageSize: 1000 });
        log.debug('COBRANZA_DEBUG', 'Invoices: ' + debugPaged.count + ' | clienteId=[' + filters.clienteId + '] | ejecutivoId=[' + filters.ejecutivoId + '] | monedaId=[' + filters.monedaId + ']');

        search.create({
            type: search.Type.INVOICE,
            filters: hf,
            columns: hCols
        }).run().each(function(r) {
            var invId = r.getValue({ name: 'internalid' });
            var cid   = r.getValue({ name: 'internalid', join: 'customer' });
            var cnum  = r.getValue({ name: 'entityid',   join: 'customer' }) || '';
            var cnm   = r.getValue({ name: 'altname',    join: 'customer' }) || '';
            var rfc   = r.getValue({ name: 'custentity_mx_rfc', join: 'customer' }) || '';
            var ph    = r.getValue({ name: 'phone', join: 'customer' }) || '';
            var em    = r.getValue({ name: 'email', join: 'customer' }) || '';
            var sr    = r.getValue({ name: 'salesrep' }) || '';
            var srn   = r.getText({  name: 'salesrep' }) || '';
            var crid  = r.getValue({ name: 'currency' }) || '';
            var crnm  = r.getText({  name: 'currency' }) || '';
            var tid   = r.getValue({ name: 'tranid' })      || '';
            var tdt   = r.getValue({ name: 'trandate' })   || '';
            var ped   = r.getText({  name: 'createdfrom' }) || '';   // Número de pedido origen
            var due   = r.getValue({ name: 'duedate' })    || '';
            var trm   = r.getText({  name: 'terms' })      || '';
            var remaining = parseFloat(r.getValue({ name: 'amountremaining' }) || 0);
            var paid      = parseFloat(r.getValue({ name: 'amountpaid' })      || 0);

            invoiceIds.push(invId);
            // DEBUG duedate - solo primeros 3
            if (invoiceIds.length <= 3) {
                log.debug('COBRANZA_DUEDATE', 'invId=' + invId + ' | tranId=' + tid + ' | duedate_raw=' + due + ' | terms=' + trm);
            }

            if (!clientMap[cid]) {
                var effectiveSR  = filters.ejecutivoId ? filters.ejecutivoId : (sr || 'SIN');
                var effectiveSRN = filters.ejecutivoId ? (ejecutivoNombre || srn || filters.ejecutivoId) : (srn || 'Sin Ejecutivo');
                clientMap[cid] = {
                    id: cid, num: cnum, name: cnm, rfc: rfc,
                    razonSocial: '',
                    address: '',
                    phone: ph, email: em,
                    salesRep: effectiveSR, salesRepName: effectiveSRN,
                    currencies: {}
                };
            }
            if (!clientMap[cid].currencies[crid]) {
                clientMap[cid].currencies[crid] = {
                    id: crid, name: crnm, invoices: {},
                    totals: { importeFactura:0, ppp5:0, totalFactura:0, haber:0, diferencia:0, vencido:0, corriente:0 }
                };
            }
            if (!clientMap[cid].currencies[crid].invoices[invId]) {
                clientMap[cid].currencies[crid].invoices[invId] = {
                    id: invId, tranId: tid, tranDate: tdt, pedido: ped,  // ped = createdfrom (SO number)
                    dueDate: due, terms: trm,
                    importeFactura: 0, ppp5: 0, totalFactura: 0,
                    haber: paid, diferencia: remaining,
                    applications: []
                };
            }
            return true;
        });

        if (!invoiceIds.length) return clientMap;

        // =========================================================
        // PASO 2: Lineas de item para calcular 5% PPP
        // =========================================================
        var lf = [
            ['internalid', 'anyof', invoiceIds],
            'AND', ['mainline', 'is', 'F'],
            'AND', ['taxline',  'is', 'F'],
            'AND', ['shipping', 'is', 'F']
        ];
        var lCols = [
            search.createColumn({ name: 'internalid' }),
            search.createColumn({ name: 'amount' }),
            search.createColumn({ name: 'custcol_zrmt_so_familia_dcto' })
        ];

        search.create({
            type: search.Type.INVOICE,
            filters: lf,
            columns: lCols
        }).run().each(function(r) {
            var invId = r.getValue({ name: 'internalid' });
            var amt   = parseFloat(r.getValue({ name: 'amount' }) || 0);
            var fam   = (r.getValue({ name: 'custcol_zrmt_so_familia_dcto' }) || '').toUpperCase().trim();
            var ppp5  = FAMILIAS_PPP.indexOf(fam) !== -1 ? amt * PPP_RATE : 0;

            // Localizar el invoice en el mapa y acumular
            Object.keys(clientMap).forEach(function(ck) {
                Object.keys(clientMap[ck].currencies).forEach(function(curk) {
                    var o = clientMap[ck].currencies[curk].invoices[invId];
                    if (o) {
                        o.importeFactura += (amt - ppp5);
                        o.ppp5           += ppp5;
                        o.totalFactura   += amt;
                    }
                });
            });
            return true;
        });

        // =========================================================
        // PASO 3: Acumular totales y clasificar vencido/corriente
        // =========================================================
        var today = new Date();
        Object.keys(clientMap).forEach(function(ck) {
            Object.keys(clientMap[ck].currencies).forEach(function(curk) {
                var t = clientMap[ck].currencies[curk].totals;
                Object.keys(clientMap[ck].currencies[curk].invoices).forEach(function(invId) {
                    var o = clientMap[ck].currencies[curk].invoices[invId];
                    t.importeFactura += o.importeFactura;
                    t.ppp5           += o.ppp5;
                    t.totalFactura   += o.totalFactura;
                    t.haber          += o.haber;
                    t.diferencia     += o.diferencia;
                    if (isVencida(o.dueDate)) t.vencido   += o.diferencia;
                    else                         t.corriente += o.diferencia;
                });
            });
        });

        // =========================================================
        // PASO 4: Pagos y NC aplicados
        // =========================================================
        var appMap = {};
        search.create({
            type: 'transaction',
            filters: [
                ['appliedtotransaction', 'anyof', invoiceIds],
                'AND', ['type', 'anyof', 'CustPymt', 'CustCred']
            ],
            columns: [
                search.createColumn({ name: 'appliedtotransaction' }),
                search.createColumn({ name: 'tranid' }),
                search.createColumn({ name: 'type' }),
                search.createColumn({ name: 'amount' }),
                search.createColumn({ name: 'trandate' })
            ]
        }).run().each(function(r) {
            var id = r.getValue('appliedtotransaction');
            if (!appMap[id]) appMap[id] = [];
            appMap[id].push({
                tranId: r.getValue('tranid'),
                type:   r.getText('type'),
                amount: parseFloat(r.getValue('amount') || 0),
                date:   r.getValue('trandate')
            });
            return true;
        });

        Object.keys(clientMap).forEach(function(ck) {
            Object.keys(clientMap[ck].currencies).forEach(function(curk) {
                Object.keys(clientMap[ck].currencies[curk].invoices).forEach(function(invId) {
                    clientMap[ck].currencies[curk].invoices[invId].applications = appMap[invId] || [];
                });
            });
        });

        enrichClientData(clientMap);
        return clientMap;
    }

    // =========================================================
    // ENRIQUECER CLIENTES CON DIRECCIÓN Y RAZÓN SOCIAL
    // =========================================================
    function enrichClientData(clientMap) {
        Object.keys(clientMap).forEach(function(cid) {
            try {
                var cRec = record.load({ type: record.Type.CUSTOMER, id: cid });
                // Razón social SAT
                clientMap[cid].razonSocial = cRec.getValue('custentity_mx_sat_registered_name') || clientMap[cid].name;
                // Dirección de facturación predeterminada
                var addrCount = cRec.getLineCount({ sublistId: 'addressbook' });
                for (var i = 0; i < addrCount; i++) {
                    var isDefault = cRec.getSublistValue({ sublistId: 'addressbook', fieldId: 'defaultbilling', line: i });
                    if (isDefault === true || isDefault === 'T') {
                        var addrSub = cRec.getSublistSubrecord({ sublistId: 'addressbook', fieldId: 'addressbookaddress', line: i });
                        var addr1   = addrSub.getValue('addr1')    || '';
                        var addr2   = addrSub.getValue('addr2')    || '';
                        var city    = addrSub.getValue('city')     || '';
                        var state   = addrSub.getValue('state')    || '';
                        var zip     = addrSub.getValue('zip')      || '';
                        var country = addrSub.getValue('country')  || '';
                        clientMap[cid].address = [addr1, addr2, city, state, zip, country].filter(Boolean).join(', ');
                        break;
                    }
                }
            } catch(e) {
                log.debug('ENRICH_ERROR', 'cid=' + cid + ' | ' + e.message);
            }
        });
    }

    // =========================================================
    // HTML DEL REPORTE
    // =========================================================
    function buildReportHTML(clientMap) {
        var byEjec = groupByEjec(clientMap);
        if (!Object.keys(byEjec).length) {
            return '<p style="padding:20px;font-family:Arial;color:#666;">No se encontraron facturas con los filtros seleccionados.</p>';
        }

        var html = '';
        Object.keys(byEjec).forEach(function(ek) {
            var ej = byEjec[ek];
            html += '<div class="ejecutivo-block">';
            html += '<div class="ejecutivo-header">Ejecutivo de Credito y Cobranza: <strong>' + escHtml(ej.name) + '</strong></div>';

            ej.clients.forEach(function(cli) {
                Object.keys(cli.currencies).forEach(function(curk) {
                    var c = cli.currencies[curk];
                    var t = c.totals;
                    var sym = c.name || '';

                    html += '<div class="cliente-block">';
                    // Encabezado estilo original
                    html += '<table class="header-table"><tr>';
                    html += '<td style="width:20%;"><img src="https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=33970&c=11081497_SB1&h=fmkn22ppoUwHvvYD6pU9qwBLxFGdxnG0lw0Rg5YHJuohPIIn" style="height:38px;width:auto;"/></td>';
                    html += '<td style="text-align:center;"><div class="report-title">GESTION COBRANZA DIARIA</div></td>';
                    html += '<td class="header-date" style="width:15%;">Fecha: ' + getTodayDisplay() + '</td>';
                    html += '</tr></table>';
                    // Nombre y RFC centrado
                    html += '<div style="text-align:center;margin:6px 0;"><strong style="font-size:14px;">' + escHtml(cli.num) + ' ' + escHtml(cli.razonSocial || cli.name) + '</strong><br>';
                    html += '<span style="font-size:12px;">R.F.C &nbsp;&nbsp; ' + escHtml(cli.rfc) + '</span></div>';
                    // Info cliente 3 columnas
                    html += '<table class="info-table">';
                    html += '<tr><td><strong>Contacto:</strong> ' + escHtml(cli.phone) + '</td>';
                    html += '<td><strong>Gestor:</strong> ' + escHtml(ej.name) + '</td>';
                    html += '<td style="text-align:right;"><strong>Saldo Vencido (' + sym + '):</strong> <span class="monto-vencido">' + fmtMoney(t.vencido) + '</span></td></tr>';
                    html += '<tr><td><strong>Telefono:</strong> ' + escHtml(cli.phone) + '</td>';
                    html += '<td><strong>E-Mail:</strong> ' + escHtml(cli.email) + '</td>';
                    html += '<td style="text-align:right;"><strong>Saldo C.Corriente (' + sym + '):</strong> <span class="monto-corriente">' + fmtMoney(t.corriente) + '</span></td></tr>';
                    html += '<tr><td colspan="2"><strong>Direccion:</strong> ' + escHtml((cli.address||'').split('<br>').join(', ').split('<BR>').join(', ')) + '</td>';
                    html += '<td style="text-align:right;"><strong>Familias para 5%:</strong> ' + FAMILIAS_PPP.join(', ') + '</td></tr>';
                    html += '</table>';

                    // Grupos por termino de credito
                    var tg = groupByTermino(c.invoices);
                    Object.keys(tg).forEach(function(term) {
                        html += '<div class="credito-group">';
                        html += '<div class="credito-label">Credito: ' + escHtml(term) + '</div>';
                        html += buildHtmlTable(tg[term]);
                        html += '</div>';
                    });
                    html += '</div>'; // cliente-block
                });
            });
            html += '</div>'; // ejecutivo-block
        });
        return html;
    }

    function buildHtmlTable(invoices) {
        var h = '';
        var gI=0, gP=0, gT=0, gH=0, gD=0;

        h += '<table class="facturas-table"><thead><tr>';
        h += '<th>Fecha</th><th>Factura</th><th>Pedido</th>';
        h += '<th>Importe Factura</th><th>5% PPP</th>';
        h += '<th>Total Factura</th><th>Haber</th>';
        h += '<th>Fecha Venc.</th><th>Diferencia</th>';
        h += '</tr></thead><tbody>';

        invoices.forEach(function(inv) {
            gI += inv.importeFactura;
            gP += inv.ppp5;
            gT += inv.totalFactura;
            gH += inv.haber;
            gD += inv.diferencia;

            h += '<tr class="inv-row">';
            h += '<td>' + escHtml(inv.tranDate) + '</td>';
            h += '<td class="factura-id">' + escHtml(inv.tranId) + '</td>';
            h += '<td>' + escHtml(inv.pedido) + '</td>';
            h += '<td>' + fmtMoney(inv.importeFactura) + '</td>';
            h += '<td>' + fmtMoney(inv.ppp5) + '</td>';
            h += '<td>' + fmtMoney(inv.totalFactura) + '</td>';
            h += '<td>' + fmtMoney(inv.haber) + '</td>';
            h += '<td>' + escHtml(inv.dueDate) + '</td>';
            h += '<td class="dif">' + fmtMoney(inv.diferencia) + '</td>';
            h += '</tr>';

            (inv.applications || []).forEach(function(a) {
                h += '<tr class="app-row">';
                h += '<td>' + escHtml(a.date) + '</td>';
                h += '<td colspan="2" class="app-label">&#8618; ' + escHtml(a.type) + ': ' + escHtml(a.tranId) + '</td>';
                h += '<td></td><td></td><td></td>';
                h += '<td class="num app-amt">(' + fmtMoney(a.amount) + ')</td>';
                h += '<td></td><td></td>';
                h += '</tr>';
            });
        });

        h += '<tr class="totales-row">';
        h += '<td colspan="3"><strong>TOTALES</strong></td>';
        h += '<td><strong>' + fmtMoney(gI) + '</strong></td>';
        h += '<td><strong>' + fmtMoney(gP) + '</strong></td>';
        h += '<td><strong>' + fmtMoney(gT) + '</strong></td>';
        h += '<td><strong>' + fmtMoney(gH) + '</strong></td>';
        h += '<td></td>';
        h += '<td class="dif"><strong>' + fmtMoney(gD) + '</strong></td>';
        h += '</tr>';
        h += '</tbody></table>';
        return h;
    }

    // =========================================================
    // XML PARA PDF (BFO)
    // =========================================================
    function buildPdfXml(clientMap) {
        var today  = getTodayDisplay();
        var byEjec = groupByEjec(clientMap);
        var pages  = '';

        Object.keys(byEjec).forEach(function(ek, ei) {
            var ej = byEjec[ek];
            ej.clients.forEach(function(cli, ci) {
                Object.keys(cli.currencies).forEach(function(curk, ri) {
                    var c   = cli.currencies[curk];
                    var t   = c.totals;
                    var sym = c.name || '';
                    var pb  = (ei > 0 || ci > 0 || ri > 0) ? 'page-break-before:always;' : '';
                    var tg  = groupByTermino(c.invoices);
                    var termContent = '';

                    Object.keys(tg).forEach(function(term) {
                        var rows = '';
                        var gI=0, gP=0, gT=0, gH=0, gD=0;

                        tg[term].forEach(function(inv) {
                            gI += inv.importeFactura;
                            gP += inv.ppp5;
                            gT += inv.totalFactura;
                            gH += inv.haber;
                            gD += inv.diferencia;

                            rows += '<tr style="font-size:7pt;">';
                            rows += pTd(escXml(inv.tranDate));
                            rows += pTd(escXml(inv.tranId));
                            rows += pTd(escXml(inv.pedido));
                            rows += pTdR(fmtMoney(inv.importeFactura));
                            rows += pTdR(fmtMoney(inv.ppp5));
                            rows += pTdR(fmtMoney(inv.totalFactura));
                            rows += pTdR(fmtMoney(inv.haber));
                            rows += pTd(escXml(inv.dueDate));
                            rows += '<td style="padding:2px 3px;border-bottom:1px solid #eee;text-align:right;color:#c0392b;"><b>' + fmtMoney(inv.diferencia) + '</b></td>';
                            rows += '</tr>';

                            (inv.applications || []).forEach(function(a) {
                                rows += '<tr style="font-size:6.5pt;background:#fffbf0;">';
                                rows += pTd(escXml(a.date));
                                rows += '<td colspan="2" style="padding:1px 3px;color:#888;font-style:italic;">&gt; ' + escXml(a.type) + ': ' + escXml(a.tranId) + '</td>';
                                rows += '<td></td><td></td><td></td>';
                                rows += '<td style="padding:1px 3px;text-align:right;color:#e67e22;">(' + fmtMoney(a.amount) + ')</td>';
                                rows += '<td></td><td></td>';
                                rows += '</tr>';
                            });
                        });

                        rows += '<tr style="background:#e8ecf0;font-weight:bold;font-size:7pt;">';
                        rows += '<td colspan="3" style="padding:2px 3px;border-top:2px solid #1F4E79;">TOTALES</td>';
                        rows += pTdRB(fmtMoney(gI));
                        rows += pTdRB(fmtMoney(gP));
                        rows += pTdRB(fmtMoney(gT));
                        rows += pTdRB(fmtMoney(gH));
                        rows += '<td style="border-top:2px solid #1F4E79;"></td>';
                        rows += '<td style="padding:2px 3px;border-top:2px solid #1F4E79;text-align:right;color:#c0392b;"><b>' + fmtMoney(gD) + '</b></td>';
                        rows += '</tr>';

                        termContent += '<p style="margin:4px 0 2px 0;"><b style="background:#2E75B6;color:#fff;padding:2px 8px;font-size:7pt;">Credito: ' + escXml(term) + '</b></p>';
                        termContent += '<table style="width:100%;border-collapse:collapse;font-size:7pt;">';
                        termContent += '<thead><tr style="background:#1F4E79;color:#fff;">';
                        termContent += '<th style="padding:3px;text-align:left;">Fecha</th>';
                        termContent += '<th style="padding:3px;text-align:left;">Factura</th>';
                        termContent += '<th style="padding:3px;text-align:left;">Pedido</th>';
                        termContent += '<th style="padding:3px;text-align:right;">Importe Factura</th>';
                        termContent += '<th style="padding:3px;text-align:right;">5% PPP</th>';
                        termContent += '<th style="padding:3px;text-align:right;">Total Factura</th>';
                        termContent += '<th style="padding:3px;text-align:right;">Haber</th>';
                        termContent += '<th style="padding:3px;text-align:left;">Fecha Venc.</th>';
                        termContent += '<th style="padding:3px;text-align:right;">Diferencia</th>';
                        termContent += '</tr></thead>';
                        termContent += '<tbody>' + rows + '</tbody></table>';
                    });

                    var logoUrl = 'https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=33970&amp;c=11081497_SB1&amp;h=fmkn22ppoUwHvvYD6pU9qwBLxFGdxnG0lw0Rg5YHJuohPIIn';
                    var addrRaw   = (cli.address || '').split('<br>').join(', ').split('<BR>').join(', ');
                    var addrClean = escXml(addrRaw);

                    pages += '<div style="' + pb + 'font-family:Arial,sans-serif;font-size:8pt;">';

                    // ── FILA 1: Logo (izq) | Título (centro) | Fecha (der)
                    pages += '<table style="width:100%;border-collapse:collapse;margin-bottom:3px;">';
                    pages += '<tr valign="middle">';
                    pages += '  <td style="width:28%;vertical-align:middle;">';
                    pages += '    <img src="' + logoUrl + '" style="width:90pt;height:30pt;"/>';
                    pages += '  </td>';
                    pages += '  <td style="text-align:center;vertical-align:middle;font-size:13pt;font-weight:bold;letter-spacing:3px;color:#000;">GESTION COBRANZA DIARIA</td>';
                    pages += '  <td style="width:15%;text-align:right;font-size:7.5pt;color:#333;vertical-align:middle;">' + today + '</td>';
                    pages += '</tr>';
                    pages += '</table>';

                    // ── Línea divisora
                    pages += '<table style="width:100%;border-collapse:collapse;margin-bottom:6px;"><tr><td style="border-bottom:1px solid #000;font-size:1pt;">&nbsp;</td></tr></table>';

                    // ── FILA 2: Número y nombre centrado + RFC
                    pages += '<p style="text-align:center;font-size:10pt;font-weight:bold;margin:3px 0 1px 0;">' + escXml(cli.num) + '&nbsp;&nbsp;&nbsp;' + escXml(cli.razonSocial || cli.name) + '</p>';
                    pages += '<p style="text-align:center;font-size:8pt;margin:0 0 5px 0;">R.F.C &nbsp;&nbsp;&nbsp; ' + escXml(cli.rfc) + '</p>';

                    // ── FILA 3: Contacto | Gestor | Saldo Vencido
                    pages += '<table style="width:100%;border-collapse:collapse;font-size:8pt;margin-bottom:2px;">';
                    pages += '<tr>';
                    pages += '  <td style="width:34%;"><b>Contacto:</b> ' + escXml(cli.phone) + '</td>';
                    pages += '  <td style="width:33%;"><b>Gestor:</b> ' + escXml(ej.name) + '</td>';
                    pages += '  <td style="width:33%;text-align:right;"><b>Saldo Vencido:</b> &nbsp;<b style="color:#c0392b;">' + fmtMoney(t.vencido) + '</b></td>';
                    pages += '</tr>';
                    pages += '<tr>';
                    pages += '  <td><b>Telefono:</b> ' + escXml(cli.phone) + '</td>';
                    pages += '  <td><b>E-Mail:</b> ' + escXml(cli.email) + '</td>';
                    pages += '  <td style="text-align:right;"><b>Saldo C.Corriente:</b> &nbsp;<b style="color:#27ae60;">' + fmtMoney(t.corriente) + '</b></td>';
                    pages += '</tr>';
                    pages += '<tr>';
                    pages += '  <td colspan="2"></td>';
                    pages += '  <td style="text-align:right;"><b>Familias para 5%: ' + FAMILIAS_PPP.join(',') + '</b></td>';
                    pages += '</tr>';
                    pages += '</table>';

                    // ── Dirección
                    pages += '<p style="font-size:8pt;margin:3px 0 5px 0;"><b>Direccion:</b> ' + addrClean + '</p>';

                    // ── Línea divisora inferior
                    pages += '<table style="width:100%;border-collapse:collapse;margin-bottom:6px;"><tr><td style="border-bottom:1px solid #000;font-size:1pt;">&nbsp;</td></tr></table>';
                    pages += termContent;
                    pages += '</div>';
                });
            });
        });

        if (!pages) pages = '<p style="font-family:Arial;padding:10px;">No se encontraron facturas.</p>';

        return '<?xml version="1.0" encoding="UTF-8"?>'
            + '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report//2.1//EN" "report.dtd">'
            + '<pdf xmlns:pdf="http://big.faceless.org/products/report/2.1"><head>'
            + '<macrolist><macro id="ftr"><p style="font-family:Arial;font-size:6pt;color:#888;text-align:center;">'
            + 'Gestion Cobranza Diaria &#8226; ' + today + ' &#8226; Pagina <pagenumber/> de <totalpages/>'
            + '</p></macro></macrolist>'
            + '<footer><pdf:fieldlist><pdf:field name="footer" value="macro:ftr"/></pdf:fieldlist></footer>'
            + '</head>'
            + '<body font-family="Arial" font-size="7.5pt" margin-top="5mm" margin-bottom="5mm" margin-left="5mm" margin-right="5mm">'
            + pages + '</body></pdf>';
    }

    // =========================================================
    // WRAPPER HTML
    // =========================================================
    function wrapWithLayout(content, pdfUrl) {
        var css = [
            'body{font-family:Arial,sans-serif;font-size:13px;background:#f0f2f5;margin:0;padding:12px;color:#222;}',
            '.top-bar{background:#1a1a2e;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;border-radius:6px;margin-bottom:18px;}',
            '.top-bar h1{color:#fff;font-size:18px;margin:0;}',
            '.btn-pdf{background:#c0392b;color:#fff;border:none;padding:9px 20px;border-radius:4px;font-size:14px;font-weight:bold;text-decoration:none;}',
            '.btn-back{background:#2980b9;color:#fff;border:none;padding:9px 16px;border-radius:4px;font-size:13px;text-decoration:none;margin-right:8px;}',
            '.ejecutivo-block{background:#fff;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.08);margin-bottom:20px;overflow:hidden;}',
            '.ejecutivo-header{background:#1F4E79;color:#fff;padding:10px 18px;font-size:14px;}',
            '.cliente-block{padding:16px 20px;border-bottom:2px solid #e8ecf0;}',
            '.report-title{font-size:20px;font-weight:bold;color:#1F4E79;letter-spacing:1px;}',
            '.header-table{width:100%;border-collapse:collapse;margin-bottom:8px;}',
            '.header-date{text-align:right;color:#555;font-size:12px;vertical-align:bottom;}',
            '.info-table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px;background:#f4f6fa;border:1px solid #dde3ed;border-radius:4px;}',
            '.info-table td{padding:5px 10px;vertical-align:top;}',
            '.info-table tr:first-child td{font-size:14px;padding-top:8px;}',
            '.monto-vencido{color:#c0392b;font-weight:bold;font-size:13px;}',
            '.monto-corriente{color:#27ae60;font-weight:bold;font-size:13px;}',
            '.credito-group{margin-top:10px;}',
            '.credito-label{background:#2E75B6;color:#fff;padding:4px 12px;font-size:12px;font-weight:bold;border-radius:3px;display:inline-block;margin-bottom:6px;}',
            '.facturas-table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px;table-layout:fixed;}',
            '.facturas-table thead tr{background:#1F4E79;color:#fff;}',
            '.facturas-table th{padding:7px 8px;white-space:nowrap;overflow:hidden;}',
            '.facturas-table th:nth-child(1){width:90px;text-align:left;}',
            '.facturas-table th:nth-child(2){width:90px;text-align:left;}',
            '.facturas-table th:nth-child(3){width:80px;text-align:left;}',
            '.facturas-table th:nth-child(4){width:13%;text-align:right;}',
            '.facturas-table th:nth-child(5){width:10%;text-align:right;}',
            '.facturas-table th:nth-child(6){width:13%;text-align:right;}',
            '.facturas-table th:nth-child(7){width:10%;text-align:right;}',
            '.facturas-table th:nth-child(8){width:90px;text-align:left;}',
            '.facturas-table th:nth-child(9){width:13%;text-align:right;}',
            '.facturas-table td{padding:5px 8px;border-bottom:1px solid #e8ecf0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
            '.facturas-table td:nth-child(1){text-align:left;}',
            '.facturas-table td:nth-child(2){text-align:left;}',
            '.facturas-table td:nth-child(3){text-align:left;}',
            '.facturas-table td:nth-child(4){text-align:right;}',
            '.facturas-table td:nth-child(5){text-align:right;}',
            '.facturas-table td:nth-child(6){text-align:right;}',
            '.facturas-table td:nth-child(7){text-align:right;}',
            '.facturas-table td:nth-child(8){text-align:left;}',
            '.facturas-table td:nth-child(9){text-align:right;}',
            '.facturas-table .inv-row:hover{background:#eef4fb;}',
            '.num{text-align:right;}',
            '.dif{color:#c0392b;font-weight:bold;}',
            '.totales-row{background:#e8ecf0;}',
            '.totales-row td{padding:6px 8px;border-top:2px solid #1F4E79;font-size:13px;}',
            '.app-row td{background:#fffbf0;font-size:11px;color:#666;padding:3px 8px;}',
            '.app-label{color:#888;font-style:italic;}',
            '.app-amt{color:#e67e22;text-align:right;}',
            '.factura-id{color:#2E75B6;font-weight:500;}'
        ].join('');

        return '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">'
            + '<title>Gestion Cobranza Diaria</title>'
            + '<style>' + css + '</style></head><body>'
            + '<div class="top-bar"><h1>Gestion Cobranza Diaria</h1>'
            + '<div>'
            + '<a href="javascript:history.back()" class="btn-back">&larr; Regresar</a>'
            + '<a href="' + pdfUrl + '" target="_blank" class="btn-pdf">Generar PDF</a>'
            + '</div></div>'
            + content
            + '</body></html>';
    }

    // =========================================================
    // HELPERS
    // =========================================================
    // Parsea fecha de NetSuite (puede venir DD/MM/YYYY o MM/DD/YYYY) y compara con hoy
    // Retorna true si la fecha ya pasó (vencida) o si no tiene fecha
    function isVencida(dateStr) {
        if (!dateStr) return true; // sin fecha = vencida
        var parts = dateStr.split('/');
        if (parts.length === 3) {
            // NetSuite SB mexicano: DD/MM/YYYY
            var d = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
            return d < new Date();
        }
        // Intentar parseo directo como fallback
        var d2 = new Date(dateStr);
        if (!isNaN(d2.getTime())) return d2 < new Date();
        return true; // si no se puede parsear, tratar como vencida
    }

    function groupByEjec(clientMap) {
        var g = {};
        Object.keys(clientMap).forEach(function(ck) {
            var cli = clientMap[ck];
            var ek  = cli.salesRep || 'SIN';
            if (!g[ek]) g[ek] = { name: cli.salesRepName || 'Sin Ejecutivo', clients: [] };
            g[ek].clients.push(cli);
        });
        return g;
    }

    function groupByTermino(invObj) {
        var g = {};
        Object.keys(invObj).forEach(function(id) {
            var inv = invObj[id];
            var t   = inv.terms || 'SIN TERMINO';
            if (!g[t]) g[t] = [];
            g[t].push(inv);
        });
        return g;
    }

    function pTd(c)   { return '<td style="padding:2px 3px;border-bottom:1px solid #eee;">' + c + '</td>'; }
    function pTdR(c)  { return '<td style="padding:2px 3px;border-bottom:1px solid #eee;text-align:right;">' + c + '</td>'; }
    function pTdRB(c) { return '<td style="padding:2px 3px;border-top:2px solid #1F4E79;text-align:right;"><b>' + c + '</b></td>'; }

    function fmtMoney(val) {
        if (!val && val !== 0) return '0.00';
        var p = parseFloat(val).toFixed(2).split('.');
        p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return p.join('.');
    }

    function escHtml(s) {
        if (!s) return '';
        return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function escXml(s) {
        if (!s) return '';
        return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
    }

    function getTodayStr() {
        var d = new Date();
        return d.getFullYear() + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0');
    }

    function getTodayDisplay() {
        var d = new Date();
        return String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + '/' + d.getFullYear();
    }

    return { onRequest: onRequest };
});