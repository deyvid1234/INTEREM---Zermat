/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/search'], (search) => {

    const beforeSubmit = (context) => {

        const rec = context.newRecord;

        if (context.type !== context.UserEventType.CREATE &&
            context.type !== context.UserEventType.EDIT) return;

        // =========================
        // VALIDACIÓN DE CANTIDAD
        // =========================
        const completedQty = parseFloat(rec.getValue('completedquantity')) || 0;
        const woId = rec.getValue('createdfrom') || rec.getValue('workorder');

        if (!woId) return;

        const woLookup = search.lookupFields({
            type: search.Type.WORK_ORDER,
            id: woId,
            columns: ['quantity', 'quantityshiprecv']
        });

        const total = parseFloat(woLookup.quantity) || 0;
        const done = parseFloat(woLookup.quantityshiprecv) || 0;

        const pending = total - done;

        if (completedQty > pending) {
            throw new Error(`La cantidad (${completedQty}) excede pendiente (${pending})`);
        }

        
    };

    return { beforeSubmit };
});