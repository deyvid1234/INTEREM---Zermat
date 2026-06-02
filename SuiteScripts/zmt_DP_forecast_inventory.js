/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/ui/serverWidget', 'N/search', 'N/file'], (serverWidget, search, file) => {

    const onRequest = (context) => {
        const { request, response } = context;

        const form = serverWidget.createForm({ title: 'Forecast VS Inventario' });

        // =========================
        // CAMPOS DE FILTRO
        // =========================
        const itemField = form.addField({
            id: 'custpage_item',
            type: serverWidget.FieldType.SELECT,
            label: 'Artículo (opcional)',
            source: 'item'
        });

        const locationField = form.addField({
            id: 'custpage_location',
            type: serverWidget.FieldType.SELECT,
            label: 'Ubicación Forecast (obligatorio)',
            source: 'location'
        });

        // =========================
        // BOTONES
        // =========================
        form.addSubmitButton({ label: 'Generar' });

        // Botón de export, solo si se generó la lista
        const exportField = form.addField({
            id: 'custpage_export_excel',
            type: serverWidget.FieldType.CHECKBOX,
            label: 'Exportar a Excel'
        });
        exportField.defaultValue = 'F';

        // =========================
        // POST: GENERAR SUBLISTA O EXPORT
        // =========================
        if (request.method === 'POST') {

            const itemId = request.parameters.custpage_item || null;
            const locationId = request.parameters.custpage_location || null;
            const isExport = request.parameters.custpage_export_excel === 'T';

            itemField.defaultValue = itemId || '';
            locationField.defaultValue = locationId || '';

            // =========================
            // VALIDACIÓN
            // =========================
            if (!locationId) {
                form.addField({
                    id: 'custpage_error',
                    type: serverWidget.FieldType.INLINEHTML,
                    label: 'error'
                }).defaultValue =
                    '<div style="color:red;font-weight:bold;">Debes seleccionar una ubicación para el forecast</div>';
                return response.writePage(form);
            }

            // =========================
            // OBTENER DATOS
            // =========================
            const rawData = getForecastData(itemId, locationId);

            const forecastByItem = {};
            rawData.forEach(r => {
                if (!forecastByItem[r.itemId]) {
                    forecastByItem[r.itemId] = { itemText: r.itemText, forecast: {} };
                }
                const key = formatDateKey(r.date);
                forecastByItem[r.itemId].forecast[key] =
                    (forecastByItem[r.itemId].forecast[key] || 0) + r.qty;
            });

            const monthSet = new Set();
            Object.values(forecastByItem).forEach(obj => {
                Object.keys(obj.forecast).forEach(m => monthSet.add(m));
            });
            const forecastKeys = Array.from(monthSet).sort((a,b) => periodToDate(a) - periodToDate(b));

            const locationSet = new Set();
            Object.keys(forecastByItem).forEach(item => {
                const inv = getInventory(item);
                Object.keys(inv).forEach(l => locationSet.add(l));
            });
            const invLocations = Array.from(locationSet);

            // =========================
            // EXPORTAR A EXCEL
            // =========================
            if (isExport) {
                const html = buildExcel(forecastByItem, forecastKeys, invLocations);
                const fileObj = file.create({
                    name: 'Forecast_vs_Inventario.xls',
                    fileType: file.Type.HTMLDOC,
                    contents: html,
                    encoding: file.Encoding.UTF_8
                });
                response.writeFile({ file: fileObj, isInline: false });
                return;
            }

            // =========================
            // SUBLISTA
            // =========================
            const sublist = form.addSublist({
                id: 'custpage_list',
                type: serverWidget.SublistType.LIST,
                label: 'Resultado'
            });

            sublist.addField({ id: 'custpage_col_item', type: serverWidget.FieldType.TEXT, label: 'ITEM' });

            const fcFieldIds = {};
            forecastKeys.forEach(key => {
                const safeId = `custpage_fc_${key.toLowerCase()}`;
                fcFieldIds[key] = safeId;
                sublist.addField({ id: safeId, type: serverWidget.FieldType.FLOAT, label: `FORECAST ${key}` });
            });

            const invFieldIds = {};
            invLocations.forEach(loc => {
                const safeLoc = loc.toLowerCase().replace(/[^a-z0-9_]/g,'_');
                const fieldId = `custpage_inv_${safeLoc}`;
                invFieldIds[loc] = fieldId;
                sublist.addField({ id: fieldId, type: serverWidget.FieldType.FLOAT, label: `UBICACIÓN ${loc}` });
            });

            sublist.addField({ id: 'custpage_total', type: serverWidget.FieldType.FLOAT, label: 'TOTAL INVENTARIO' });

            // =========================
            // LLENADO
            // =========================
            let line = 0;
            Object.keys(forecastByItem).forEach(item => {
                const data = forecastByItem[item];

                sublist.setSublistValue({ id: 'custpage_col_item', line, value: data.itemText || item });

                forecastKeys.forEach(key => {
                    sublist.setSublistValue({
                        id: fcFieldIds[key],
                        line,
                        value: (data.forecast[key] || 0).toString()
                    });
                });

                const invMap = getInventory(item);
                let total = 0;
                invLocations.forEach(loc => {
                    const qty = invMap[loc] || 0;
                    total += qty;
                    sublist.setSublistValue({ id: invFieldIds[loc], line, value: qty.toString() });
                });

                sublist.setSublistValue({ id: 'custpage_total', line, value: total.toString() });

                line++;
            });
        }

        response.writePage(form);
    };

    // =========================
    // FUNCIONES AUXILIARES
    // =========================
    const buildExcel = (forecastByItem, forecastKeys, invLocations) => {
        let html = '<table border="1"><tr><th>ITEM</th>';
        forecastKeys.forEach(fk => html += `<th>FORECAST ${fk}</th>`);
        invLocations.forEach(loc => html += `<th>UBICACIÓN ${loc}</th>`);
        html += '<th>TOTAL INVENTARIO</th></tr>';

        Object.keys(forecastByItem).forEach(item => {
            const data = forecastByItem[item];
            html += `<tr><td>${data.itemText || item}</td>`;
            forecastKeys.forEach(fk => html += `<td>${data.forecast[fk] || 0}</td>`);
            let total = 0;
            invLocations.forEach(loc => {
                const qty = getInventory(item)[loc] || 0;
                total += qty;
                html += `<td>${qty}</td>`;
            });
            html += `<td>${total}</td></tr>`;
        });

        html += '</table>';
        return html;
    };

    const getForecastData = (itemId, locationId) => {
        const filters = [];
        if (itemId) filters.push(['item','anyof',itemId]);
        if (locationId) {
            if (filters.length) filters.push('AND');
            filters.push(['location','anyof',locationId]);
        }
        const data = [];
        search.create({
            type: search.Type.ITEM_DEMAND_PLAN,
            filters: filters,
            columns: ['item','demanddate','quantity']
        }).run().each(r => {
            let dt = r.getValue('demanddate');
            if (!(dt instanceof Date)) {
                const p = dt.split('/');
                dt = new Date(p[2], p[1]-1, p[0]);
            }
            const qty = parseFloat(r.getValue('quantity')) || 0;
            if (qty > 0) data.push({ itemId: r.getValue('item'), itemText: r.getText('item'), date: dt, qty });
            return true;
        });
        return data;
    };

    const getInventory = (itemId) => {
        const map = {};
        search.create({
            type: search.Type.INVENTORY_BALANCE,
            filters: [['item','anyof',itemId]],
            columns: ['location','available']
        }).run().each(r => {
            const loc = r.getText('location');
            const qty = parseFloat(r.getValue('available')) || 0;
            map[loc] = (map[loc] || 0) + qty;
            return true;
        });
        return map;
    };

    const formatDateKey = (d) => {
        const m = ["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];
        return m[d.getMonth()] + ('' + d.getFullYear()).slice(-2);
    };

    const periodToDate = (key) => {
        const map = {"ENE":0,"FEB":1,"MAR":2,"ABR":3,"MAY":4,"JUN":5,"JUL":6,"AGO":7,"SEP":8,"OCT":9,"NOV":10,"DIC":11};
        const m = map[key.substring(0,3)];
        const y = 2000 + parseInt(key.substring(3,5));
        return new Date(y,m,1).getTime();
    };

    return { onRequest };
});