/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/search', 'N/log'], (record, search, log) => {

    const LOCATION_MULTISELECT_FIELD = 'custitem_auto_create_locations';

    function afterSubmit(context) {
        try {
            if (
                context.type !== context.UserEventType.CREATE &&
                context.type !== context.UserEventType.EDIT
            ) {
                return;
            }

            const rec = context.newRecord;
            const itemId = rec.id;

            let selectedLocations = rec.getValue({
                fieldId: LOCATION_MULTISELECT_FIELD
            });

            if (!selectedLocations || selectedLocations.length === 0) {
                return;
            }

            if (!Array.isArray(selectedLocations)) {
                selectedLocations = [selectedLocations];
            }

            let itemSubsidiary = rec.getValue({ fieldId: 'subsidiary' });

            if (Array.isArray(itemSubsidiary) && itemSubsidiary.length > 0) {
                itemSubsidiary = String(itemSubsidiary[0]);
            } else if (itemSubsidiary) {
                itemSubsidiary = String(itemSubsidiary);
            } else {
                itemSubsidiary = null;
            }

            log.emergency({
                title: 'SUBSIDIARIA DEL ITEM',
                details: {
                    itemId,
                    itemSubsidiary
                }
            });

            for (let i = 0; i < selectedLocations.length; i++) {
                const locationId = selectedLocations[i];

                try {
                    log.emergency({
                        title: 'PROCESANDO UBICACION',
                        details: {
                            itemId,
                            locationId
                        }
                    });

                    const existingId = findExistingILC(itemId, locationId);
                    if (existingId) {
                        log.emergency({
                            title: 'YA EXISTE ILC',
                            details: {
                                itemId,
                                locationId,
                                ilcId: existingId
                            }
                        });
                        continue;
                    }

                    const locationSubsidiary = getLocationSubsidiary(locationId);

                    log.emergency({
                        title: 'SUBSIDIARIA DE LA UBICACION',
                        details: {
                            locationId,
                            locationSubsidiary
                        }
                    });

                    if (!locationSubsidiary) {
                        log.error({
                            title: 'UBICACION SIN SUBSIDIARIA',
                            details: { locationId }
                        });
                        continue;
                    }

                    if (String(itemSubsidiary) !== String(locationSubsidiary)) {
                        log.error({
                            title: 'SUBSIDIARIA NO COMPATIBLE',
                            details: {
                                itemId,
                                itemSubsidiary,
                                locationId,
                                locationSubsidiary
                            }
                        });
                        continue;
                    }

                    const ilc = record.create({
                        type: 'itemlocationconfiguration',
                        defaultValues: {
                            item: itemId
                        }
                    });

                    ilc.setValue({
                        fieldId: 'subsidiary',
                        value: Number(itemSubsidiary)
                    });

                    ilc.setValue({
                        fieldId: 'location',
                        value: Number(locationId)
                    });

                    ilc.setValue({
                        fieldId: 'itemid',
                        value: String(itemId)
                    });

                    ilc.setValue({
                        fieldId: 'name',
                        value: `AUTO ILC ITEM ${itemId} LOC ${locationId}`
                    });

                    const ilcId = ilc.save({
                        enableSourcing: true,
                        ignoreMandatoryFields: false
                    });

                    log.emergency({
                        title: 'ILC CREADO',
                        details: {
                            itemId,
                            locationId,
                            ilcId
                        }
                    });

                } catch (e) {
                    log.error({
                        title: 'ERROR CREANDO ILC',
                        details: {
                            itemId,
                            locationId,
                            name: e.name,
                            message: e.message,
                            stack: e.stack
                        }
                    });
                }
            }

        } catch (e) {
            log.error({
                title: 'ERROR GENERAL',
                details: {
                    name: e.name,
                    message: e.message,
                    stack: e.stack
                }
            });
        }
    }

    function findExistingILC(itemId, locationId) {
        const result = search.create({
            type: 'itemlocationconfiguration',
            filters: [
                ['item', 'anyof', itemId],
                'AND',
                ['location', 'anyof', locationId]
            ],
            columns: ['internalid']
        }).run().getRange({ start: 0, end: 1 });

        return (result && result.length > 0)
            ? result[0].getValue({ name: 'internalid' })
            : null;
    }

    function getLocationSubsidiary(locationId) {
        try {
            const locationRec = record.load({
                type: record.Type.LOCATION,
                id: locationId,
                isDynamic: false
            });

            const subsidiaryValue = locationRec.getValue({
                fieldId: 'subsidiary'
            });

            log.emergency({
                title: 'SUBSIDIARIA ID DE LA UBICACION',
                details: {
                    locationId,
                    subsidiaryValue
                }
            });

            if (Array.isArray(subsidiaryValue) && subsidiaryValue.length > 0) {
                return String(subsidiaryValue[0]);
            }

            return subsidiaryValue ? String(subsidiaryValue) : null;

        } catch (e) {
            log.error({
                title: 'ERROR OBTENIENDO SUBSIDIARIA DE UBICACION',
                details: {
                    locationId,
                    name: e.name,
                    message: e.message
                }
            });
            return null;
        }
    }

    return {
        afterSubmit
    };
});