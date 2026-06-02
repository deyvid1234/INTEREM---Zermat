/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/query', 'N/log'], (query, log) => {

    const SUBLIST_ID = 'item';
    const ITEM_FIELD = 'item';
    const TARGET_FIELD = 'custcol_b1_cod_cte';

    function beforeSubmit(context) {
        try 
        {
            if (
                context.type !== context.UserEventType.CREATE &&
                context.type !== context.UserEventType.EDIT
            ) {
                return;
            }

            const record = context.newRecord;
            const customerId = record.getValue({ fieldId: 'entity' });

            if (!customerId) {
                log.debug({
                    title: 'beforeSubmit',
                    details: 'No hay cliente en la transacción.'
                });
                return;
            }
            const lineCount = record.getLineCount({ sublistId: SUBLIST_ID });
            if (!lineCount || lineCount <= 0) {
                return;
            }

            // Paso 1: validar si el cliente tiene al menos un registro en customrecord_scm_customerpartnumber
            const existsQuery = `
                SELECT 1
                FROM customrecord_scm_customerpartnumber c
                WHERE c.custrecord_scm_cpn_customer = ?
            `;

            const existsResult = query.runSuiteQL({
                query: existsQuery,
                params: [customerId]
            }).asMappedResults();
            const customerHasMappings = existsResult && existsResult.length > 0;

            // Si no tiene registros, setear todas las líneas con el display del item
            if (!customerHasMappings) {
                for (let i = 0; i < lineCount; i++) {
                    const itemId = record.getSublistValue({
                        sublistId: SUBLIST_ID,
                        fieldId: ITEM_FIELD,
                        line: i
                    });

                    if (!itemId) {
                        continue;
                    }

                    const itemText = record.getSublistText({
                        sublistId: SUBLIST_ID,
                        fieldId: ITEM_FIELD,
                        line: i
                    });

                    if (itemText) {
                        record.setSublistValue({
                            sublistId: SUBLIST_ID,
                            fieldId: TARGET_FIELD,
                            line: i,
                            value: String(itemText)
                        });
                    }
                }
                return;
            }

            // Paso 2: si sí existen registros para el cliente, ejecutar lógica por item
            const itemIds = [];
            const lineData = [];

            for (let i = 0; i < lineCount; i++) {
                const itemId = record.getSublistValue({
                    sublistId: SUBLIST_ID,
                    fieldId: ITEM_FIELD,
                    line: i
                });

                if (!itemId) {
                    continue;
                }

                const numericItemId = Number(itemId);

                lineData.push({
                    line: i,
                    itemId: numericItemId
                });

                if (!itemIds.includes(numericItemId)) {
                    itemIds.push(numericItemId);
                }
            }

            if (!itemIds.length) {
                return;
            }

            const itemPlaceholders = itemIds.map(() => '?').join(', ');
            const suiteQL = `
                SELECT
                    c.custrecord_scm_cpn_item AS itemid,
                    c.name AS codigo
                FROM customrecord_scm_customerpartnumber c
                WHERE c.custrecord_scm_cpn_customer = ?
                  AND c.custrecord_scm_cpn_item IN (${itemPlaceholders})
            `;

            const params = [customerId, ...itemIds];
            const results = query.runSuiteQL({
                query: suiteQL,
                params: params
            }).asMappedResults() || [];

            const customerPartMap = {};
            results.forEach(row => {
                if (row.itemid) {
                    customerPartMap[String(row.itemid)] = row.codigo;
                }
            });

            for (let i = 0; i < lineData.length; i++) {
                const currentLine = lineData[i].line;
                const itemId = String(lineData[i].itemId);

                let codigo = customerPartMap[itemId];

                // Si no hubo match para ese item, usar el display del item
                if (!codigo) {
                    codigo = record.getSublistText({
                        sublistId: SUBLIST_ID,
                        fieldId: ITEM_FIELD,
                        line: currentLine
                    });
                }

                if (codigo) {
                    record.setSublistValue({
                        sublistId: SUBLIST_ID,
                        fieldId: TARGET_FIELD,
                        line: currentLine,
                        value: String(codigo)
                    });
                }
            }


        } catch (e) {
            log.error({
                title: 'Error en beforeSubmit',
                details: e
            });
            throw e;
        }
    }

    return {
        beforeSubmit
    };
});