/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 */
define(['N/search', 'N/record', 'N/log', 'N/runtime'], (search, record, log, runtime) => {

    const getInputData = () => {
        const currentScript = runtime.getCurrentScript();

        const itemFilter = currentScript.getParameter({ name: 'custscript_item_filter' }) || null;
        const locationFilter = currentScript.getParameter({ name: 'custscript_location_filter' }) || null;
        const inventoryLocation = currentScript.getParameter({ name: 'custscript_inventory_location' }) || null;

        log.debug('Parametros recibidos', { itemFilter, locationFilter, inventoryLocation });

        let filters = [];
        if (itemFilter) filters.push(['item','anyof',itemFilter]);
        if (locationFilter) {
            if (filters.length > 0) filters.push('AND');
            filters.push(['location','anyof',locationFilter]);
        }

        log.debug('Filtros finales', filters);

        return search.create({
            type: search.Type.ITEM_DEMAND_PLAN,
            filters: filters,
            columns: ['internalid','item','location']
        });
    };

    const map = (context) => {
        const searchResult = JSON.parse(context.value);
        const planId = searchResult.id;
        const itemId = searchResult.values.item.value;

        const planRec = record.load({ type: 'itemdemandplan', id: planId });

        const lineCount = planRec.getLineCount({ sublistId: 'demandplandetail' });
        const columnCount = planRec.getMatrixHeaderCount({ sublistId: 'demandplandetail', fieldId: 'quantity' });

        let forecast = {};

        for (let i=0; i<lineCount; i++) {
            const startDate = planRec.getSublistValue({ sublistId: 'demandplandetail', fieldId: 'startdate', line: i });
            for (let col=0; col<columnCount; col++) {
                const qty = planRec.getMatrixSublistValue({ sublistId: 'demandplandetail', fieldId: 'quantity', line: i, column: col });
                if (qty && parseFloat(qty) !== 0) {
                    const monthKey = formatMonth(startDate);
                    forecast[monthKey] = (forecast[monthKey] || 0) + parseFloat(qty);
                    log.debug('🔥 ENCONTRADO', { line: i, column: col, startDate, quantity: qty });
                }
            }
        }

        context.write(itemId, JSON.stringify({ forecast }));
    };

    const reduce = (context) => {
        const itemId = context.key;
        let forecast = {};

        context.values.forEach(val => {
            const data = JSON.parse(val);
            if (data.forecast) {
                Object.keys(data.forecast).forEach(month => {
                    forecast[month] = (forecast[month] || 0) + data.forecast[month];
                });
            }
        });

        // Inventario: igual que Suitelet, sin filtros jerárquicos problemáticos
        let inventory = {};
        let totalInventory = 0;
        try {
            const invSearch = search.create({
                type: search.Type.INVENTORY_BALANCE,
                filters: [['item','anyof',itemId]],
                columns: ['location','available']
            });

            invSearch.run().each(r => {
                const locName = r.getText('location');
                const qty = parseFloat(r.getValue('available')) || 0;
                inventory[locName] = qty;
                totalInventory += qty;
                return true;
            });
        } catch (e) {
            log.error('Error inventario', e);
        }

        log.debug('RESULTADO FINAL', { item: itemId, forecast, inventory, totalInventory });
    };

    const summarize = (summary) => {
        log.debug('INFO', 'Map/Reduce finalizado');
        if (summary.errors) {
            Object.keys(summary.errors).forEach(key => log.error('ERROR', summary.errors[key]));
        }
    };

    const formatMonth = (dateStr) => {
        const d = new Date(dateStr);
        const months = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
        return months[d.getMonth()] + ('' + d.getFullYear()).slice(2);
    };

    return { getInputData, map, reduce, summarize };
});