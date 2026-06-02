/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 */
define(['N/currentRecord'], (currentRecord) => {

    function pageInit() {}

    function generateTransfers() {

        const rec = currentRecord.get();

        let selected = [];

        const lineCount = rec.getLineCount({
            sublistId: 'custpage_results'
        });

        for (let i = 0; i < lineCount; i++) {

            const isSelected = rec.getSublistValue({
                sublistId: 'custpage_results',
                fieldId: 'select',
                line: i
            });

            if (isSelected === true || isSelected === 'T') {

                const woId = rec.getSublistValue({
                    sublistId: 'custpage_results',
                    fieldId: 'woid',
                    line: i
                });

                selected.push(woId);
            }
        }

        rec.setValue({
            fieldId: 'custpage_selected',
            value: selected.join(',')
        });

        rec.setValue({
            fieldId: 'custpage_action',
            value: 'generate'
        });

        document.forms[0].submit();
    }

    return {
        pageInit,
        generateTransfers
    };
});