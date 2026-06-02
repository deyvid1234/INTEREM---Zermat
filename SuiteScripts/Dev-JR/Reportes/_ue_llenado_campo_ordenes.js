/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */

define(['N/record', 'N/search', 'N/log'], (record, search, log) => {

    const afterSubmit = (context) => {

        // Solo CREATE y EDIT
        if (
            context.type !== context.UserEventType.CREATE &&
            context.type !== context.UserEventType.EDIT
        ) {
            return;
        }

        try {

            const soId = context.newRecord.id;

            const soRec = record.load({
                type: record.Type.SALES_ORDER,
                id: soId,
                isDynamic: false
            });

            const lineCount = soRec.getLineCount({
                sublistId: 'item'
            });

            const itemCache = {};
            const results = [];

            // =====================================================
            // RECORRER LÍNEAS DEL SALES ORDER
            // =====================================================
            for (let i = 0; i < lineCount; i++) {

                const itemId = soRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'item',
                    line: i
                });

                const itemType = soRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'itemtype',
                    line: i
                });

                const isTaxLine = soRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'istaxline',
                    line: i
                });

                // OMITIR líneas inválidas
                if (!itemId || itemType === 'Description' || isTaxLine === true || isTaxLine === 'T') {
                    continue;
                }

                const quantity = soRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'quantity',
                    line: i
                }) || 0;

                const price = soRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'rate',
                    line: i
                }) || 0;

                const amount = soRec.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'amount',
                    line: i
                }) || 0;

                const itemText = soRec.getSublistText({
                    sublistId: 'item',
                    fieldId: 'item',
                    line: i
                }) || '';

                // =====================================================
                // CACHE DE COMERCIO INTERNACIONAL
                // =====================================================
                if (!itemCache[itemId]) {

                    let fraccion = '-';
                    let envase = '-';
                    let contenido = '-';

                    try {

                        const lookup = search.create({
                            type: 'customrecord_int_comerciointernacional',
                            filters: [
                                ['custrecord_zi_int_item', 'anyof', itemId]
                            ],
                            columns: [
                                'custrecord_zi_item_fraccaranpais',
                                'custrecord_zi_item_envasepais',
                                'custrecord_zi_item_contenidopais'
                            ]
                        });

                        lookup.run().each(r => {

                            fraccion =
                                r.getText('custrecord_zi_item_fraccaranpais') ||
                                r.getValue('custrecord_zi_item_fraccaranpais') ||
                                '-';

                            envase =
                                r.getText('custrecord_zi_item_envasepais') ||
                                r.getValue('custrecord_zi_item_envasepais') ||
                                '-';

                            contenido =
                                r.getText('custrecord_zi_item_contenidopais') ||
                                r.getValue('custrecord_zi_item_contenidopais') ||
                                '-';

                            return false;
                        });

                    } catch (e) {
                        log.error('Error lookup item ' + itemId, e);
                    }

                    itemCache[itemId] = {
                        fraccion,
                        envase,
                        contenido
                    };
                }

                const data = itemCache[itemId];

                // =====================================================
                // RESULTADO FINAL
                // =====================================================
                results.push({
                    item: itemText,
                    quantity,
                    price,
                    amount,
                    fraccion: data.fraccion,
                    envase: data.envase,
                    contenido: data.contenido
                });
            }

            // =====================================================
            // GUARDAR EN CAMPO DEL SALES ORDER
            // =====================================================
            soRec.setValue({
                fieldId: 'custbody_so_comercio_data',
                value: JSON.stringify(results)
            });

            soRec.save({
                enableSourcing: false,
                ignoreMandatoryFields: true
            });

            log.debug('Comercio Data Guardado', results);

        } catch (e) {
            log.error('Error User Event SO Comercio', e);
        }
    };

    return {
        afterSubmit
    };
});