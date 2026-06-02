/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/log'], (record, log) => {

    const afterSubmit = (context) => {

        try {

            // ==========================================
            // SOLO CREATE Y EDIT
            // ==========================================
            if (
                context.type !== context.UserEventType.CREATE &&
                context.type !== context.UserEventType.EDIT
            ) {
                return;
            }

            const rec = context.newRecord;

            // ==========================================
            // CARGAR REGISTRO
            // ==========================================
            const invoiceRecord = record.load({
                type: rec.type,
                id: rec.id,
                isDynamic: false
            });

            // ==========================================
            // TOTAL
            // ==========================================
            const total = parseFloat(
                invoiceRecord.getValue({
                    fieldId: 'total'
                })
            ) || 0;

            log.debug('total', total);

            const subtotal = parseFloat(
                invoiceRecord.getValue({
                    fieldId: 'subtotal'
                })
            ) || 0;

            log.debug('subtotal', subtotal);

            // ==========================================
            // MONTO EN LETRA ESPAÑOL
            // ==========================================
            const amountSpanish = numberToWordsSpanish(total);

            const amountSpanishSubtotal =
                numberToWordsSpanish(subtotal);

            // ==========================================
            // MONTO EN LETRA INGLES
            // ==========================================
            const amountEnglish = numberToWordsEnglish(total);

            const amountEnglishSubtotal =
                numberToWordsEnglish(subtotal);

            // ==========================================
            // SET VALUES
            // ==========================================
            invoiceRecord.setValue({
                fieldId: 'custbody_monto_letra_es',
                value: amountSpanish
            });

            invoiceRecord.setValue({
                fieldId: 'custbody_monto_letra_es_sub',
                value: amountSpanishSubtotal
            });

            invoiceRecord.setValue({
                fieldId: 'custbody_monto_letra_en',
                value: amountEnglish
            });

            invoiceRecord.setValue({
                fieldId: 'custbody_monto_letra_en_sub',
                value: amountEnglishSubtotal
            });

            // ==========================================
            // GUARDAR
            // ==========================================
            invoiceRecord.save({
                enableSourcing: false,
                ignoreMandatoryFields: true
            });

            log.debug(
                'MONTO_LETRA_OK',
                'Se actualizaron los montos en letra.'
            );

        } catch (e) {

            log.error({
                title: 'ERROR afterSubmit',
                details: e
            });

        }

    };

    // =====================================================
    // ESPAÑOL
    // =====================================================
    function numberToWordsSpanish(amount) {

        const integerPart = Math.floor(amount);
        const decimalPart = Math.round((amount - integerPart) * 100);

        const words = convertNumberSpanish(integerPart);

        return `${words} DOLARES ${decimalPart
            .toString()
            .padStart(2, '0')}/100 USD`;

    }

    function convertNumberSpanish(number) {

        const units = [
            '', 'UNO', 'DOS', 'TRES', 'CUATRO',
            'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'
        ];

        const teens = [
            'DIEZ', 'ONCE', 'DOCE', 'TRECE',
            'CATORCE', 'QUINCE', 'DIECISEIS',
            'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'
        ];

        const tens = [
            '', '', 'VEINTE', 'TREINTA', 'CUARENTA',
            'CINCUENTA', 'SESENTA', 'SETENTA',
            'OCHENTA', 'NOVENTA'
        ];

        const hundreds = [
            '', 'CIENTO', 'DOSCIENTOS',
            'TRESCIENTOS', 'CUATROCIENTOS',
            'QUINIENTOS', 'SEISCIENTOS',
            'SETECIENTOS', 'OCHOCIENTOS',
            'NOVECIENTOS'
        ];

        if (number === 0) return 'CERO';

        if (number === 100) return 'CIEN';

        if (number < 10) {
            return units[number];
        }

        if (number < 20) {
            return teens[number - 10];
        }

        if (number < 30) {

            if (number === 20) return 'VEINTE';

            return 'VEINTI' + units[number - 20];

        }

        if (number < 100) {

            const ten = Math.floor(number / 10);
            const unit = number % 10;

            return tens[ten] +
                (unit > 0 ? ' Y ' + units[unit] : '');

        }

        if (number < 1000) {

            const hundred = Math.floor(number / 100);
            const remainder = number % 100;

            return hundreds[hundred] +
                (remainder > 0
                    ? ' ' + convertNumberSpanish(remainder)
                    : '');

        }

        if (number < 1000000) {

            const thousand = Math.floor(number / 1000);
            const remainder = number % 1000;

            let thousandText = '';

            if (thousand === 1) {
                thousandText = 'MIL';
            } else {
                thousandText =
                    convertNumberSpanish(thousand) + ' MIL';
            }

            return thousandText +
                (remainder > 0
                    ? ' ' + convertNumberSpanish(remainder)
                    : '');

        }

        if (number < 1000000000) {

            const million = Math.floor(number / 1000000);
            const remainder = number % 1000000;

            let millionText = '';

            if (million === 1) {
                millionText = 'UN MILLON';
            } else {
                millionText =
                    convertNumberSpanish(million) + ' MILLONES';
            }

            return millionText +
                (remainder > 0
                    ? ' ' + convertNumberSpanish(remainder)
                    : '');

        }

        return '';

    }

    // =====================================================
    // INGLES
    // =====================================================
    function numberToWordsEnglish(amount) {

        const integerPart = Math.floor(amount);
        const decimalPart = Math.round((amount - integerPart) * 100);

        const words = convertNumberEnglish(integerPart);

        return `${words} DOLARES ${decimalPart
            .toString()
            .padStart(2, '0')}/100 USD`;

    }

    function convertNumberEnglish(number) {

        const units = [
            '', 'ONE', 'TWO', 'THREE', 'FOUR',
            'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'
        ];

        const teens = [
            'TEN', 'ELEVEN', 'TWELVE',
            'THIRTEEN', 'FOURTEEN',
            'FIFTEEN', 'SIXTEEN',
            'SEVENTEEN', 'EIGHTEEN',
            'NINETEEN'
        ];

        const tens = [
            '', '', 'TWENTY', 'THIRTY',
            'FORTY', 'FIFTY', 'SIXTY',
            'SEVENTY', 'EIGHTY', 'NINETY'
        ];

        if (number === 0) return 'ZERO';

        if (number < 10) {
            return units[number];
        }

        if (number < 20) {
            return teens[number - 10];
        }

        if (number < 100) {

            const ten = Math.floor(number / 10);
            const unit = number % 10;

            return tens[ten] +
                (unit > 0 ? '-' + units[unit] : '');

        }

        if (number < 1000) {

            const hundred = Math.floor(number / 100);
            const remainder = number % 100;

            return units[hundred] + ' HUNDRED' +
                (remainder > 0
                    ? ' AND ' + convertNumberEnglish(remainder)
                    : '');

        }

        if (number < 1000000) {

            const thousand = Math.floor(number / 1000);
            const remainder = number % 1000;

            return convertNumberEnglish(thousand) +
                ' THOUSAND' +
                (remainder > 0
                    ? ' ' + convertNumberEnglish(remainder)
                    : '');

        }

        if (number < 1000000000) {

            const million = Math.floor(number / 1000000);
            const remainder = number % 1000000;

            return convertNumberEnglish(million) +
                ' MILLION' +
                (remainder > 0
                    ? ' ' + convertNumberEnglish(remainder)
                    : '');

        }

        return '';

    }

    return {
        afterSubmit
    };

});