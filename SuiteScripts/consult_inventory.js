/**
 * @NApiVersion 2.1
 * @NScriptType Restlet
 */

define(['N/search', 'N/log'], (search, log) => {

    const post = (requestBody) => {

        try {

            const itemId = requestBody.itemId;
            const locationId = requestBody.locationId;

            if (!itemId) {
                return {
                    success: false,
                    message: 'El Id de código es requerido'
                };
            }

            if (!locationId) {
                return {
                    success: false,
                    message: 'El Id de la ubicación es requerida'
                };
            }

            const itemSearch = search.create({
                type: search.Type.ITEM,
                filters: [
                    ['internalid', 'anyof', itemId],
                    'AND',
                    ['inventorylocation', 'anyof', locationId]
                ],
                columns: [
                    'itemid',
                    'displayname',
                    'locationquantityavailable',
                    'locationquantityonhand'
                ]
            });

            const results = itemSearch.run().getRange({
                start: 0,
                end: 1
            });

            if (!results || results.length === 0) {

                return {
                    success: true,
                    exists: false,
                    available: 0,
                    onHand: 0,
                    message: 'No hay inventario'
                };
            }

            const result = results[0];

            const available = parseFloat(
                result.getValue('locationquantityavailable')
            ) || 0;

            const onHand = parseFloat(
                result.getValue('locationquantityonhand')
            ) || 0;

            const displayname = result.getValue('displayname')
            || '';

            const code = result.getValue('itemId')
            || '';

            return {
                success: true,
                exists: available > 0,
                itemId,
                code,
                displayname, 
                locationId,
                available,
                onHand
            };

        } catch (e) {

            log.error({
                title: 'ERROR RESTLET',
                details: e
            });

            return {
                success: false,
                message: e.message
            };
        }
    };

    return {
        post
    };

});