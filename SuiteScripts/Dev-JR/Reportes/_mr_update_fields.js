/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 */

define(['N/search', 'N/record', 'N/log'], (search, record, log) => {

    // =====================================================
    // INPUT
    // =====================================================

    const getInputData = () => {

        return search.create({
            type: search.Type.SALES_ORDER,
            filters: [
                ['mainline', 'is', 'T']
            ],
            columns: [
                'internalid'
            ]
        });
    };

    // =====================================================
    // MAP
    // =====================================================

    const map = (context) => {

        const result = JSON.parse(context.value);
        const orderId = result.id;

        try {


            const rec = record.load({
                type: record.Type.SALES_ORDER,
                id: orderId
            });

            rec.save();
            log.debug('SO actualizado', orderId);

        } catch (e) {

            log.error('Error SO ' + orderId, e);
        }
    };

    // =====================================================
    // REDUCE (no usado)
    // =====================================================

    const reduce = () => { };

    // =====================================================
    // SUMMARIZE
    // =====================================================

    const summarize = (summary) => {

        log.audit('Map/Reduce finalizado');

        summary.mapSummary.errors.iterator().each((key, error) => {

            log.error('MAP ERROR ' + key, error);
            return true;
        });
    };

    return {
        getInputData,
        map,
        reduce,
        summarize
    };
});