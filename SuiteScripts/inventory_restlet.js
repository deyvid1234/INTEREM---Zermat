/**
 * @NApiVersion 2.1
 * @NScriptType Restlet
 */

define(['N/search', 'N/log'], (search, log) => {

    const get = (requestParams) => {

        try {

            const itemId = requestParams.itemId;
            const locationId = requestParams.locationId;

            // Validaciones
            if (!itemId) {
                return {
                    success: false,
                    message: 'itemId es requerido'
                };
            }

            if (!locationId) {
                return {
                    success: false,
                    message: 'locationId es requerido'
                };
            }

            // Consulta inventory item por ubicación
            const itemSearch = search.create({
                type: search.Type.ITEM,
                filters: [
                    ['internalid', 'anyof', itemId],
                    'AND',
                    ['inventorylocation', 'anyof', locationId]
                ],
                columns: [
                    'itemid',
                    'locationquantityavailable',
                    'locationquantityonhand',
                    'inventorylocation'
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
                    message: 'No existe inventario para el artículo en la ubicación indicada'
                };
            }

            const result = results[0];

            const available = parseFloat(
                result.getValue('locationquantityavailable')
            ) || 0;

            const onHand = parseFloat(
                result.getValue('locationquantityonhand')
            ) || 0;

            return {
                success: true,
                exists: available > 0,
                itemId: itemId,
                locationId: locationId,
                available: available,
                onHand: onHand
            };

        } catch (e) {

            log.error({
                title: 'ERROR RESTLET INVENTORY',
                details: e
            });

            return {
                success: false,
                message: e.message
            };
        }
    };

    return {
        get
    };

});