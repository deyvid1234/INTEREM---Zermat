/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 * @NModuleScope SameAccount
 */

define(['N/https', 'N/log', 'N/search', 'N/format', 'N/email', 'N/record'],
(https, log, search, format, email, record) => {

    const BANXICO_TOKEN = 'bb312a2d4101629d2832141bfa77fe0374d52c6584ecd5fc8a7cbea5548c19a6';
    const NOTIFY_EMAILS = [
                'cguerrero@zermat.com.mx',
                'gventura@zermat.com.mx',
                'agonzalez@zermat.com.mx'
                ];

    const SERIES = {
        USD: 'SF43718',
        EUR: 'SF46410'
    };

    const MXN_ID = 1;
    const USD_ID = 2;
    const EUR_ID = 4;

    // ======================================================
    // 🇲🇽 Feriados oficiales México (ajustable)
    // ======================================================
    const HOLIDAYS_MX = [
        '2025-01-01', '2025-02-03', '2025-03-17',
        '2025-05-01', '2025-09-16', '2025-11-17', '2025-12-25'
    ];

    // ======================================================
    // Funciones auxiliares
    // ======================================================
    function isHoliday(date) {
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        return HOLIDAYS_MX.includes(`${yyyy}-${mm}-${dd}`);
    }

    function subtractBusinessDays(date, days) {
        const d = new Date(date);
        let remaining = days;
        while (remaining > 0) {
            d.setDate(d.getDate() - 1);
            const day = d.getDay();
            if (day >= 1 && day <= 5 && !isHoliday(d)) remaining--;
        }
        // Asegura que el resultado sea hábil
        while (d.getDay() === 0 || d.getDay() === 6 || isHoliday(d)) {
            d.setDate(d.getDate() - 1);
        }
        return d;
    }

    function formatDateForBanxico(date) {
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        return `${yyyy}%2D${mm}%2D${dd}`;
    }

    function upsertCurrencyRate(baseId, currencyId, rate, label, startOfDay, endOfDay) {
        const existingRate = search.create({
            type: 'currencyrate',
            filters: [
                ['basecurrency', 'anyof', baseId],
                'AND', ['transactioncurrency', 'anyof', currencyId],
                'AND', ['effectivedate', 'onorafter', format.format({ value: startOfDay, type: format.Type.DATE })],
                'AND', ['effectivedate', 'onorbefore', format.format({ value: endOfDay, type: format.Type.DATE })]
            ],
            columns: ['internalid', 'exchangerate']
        }).run().getRange({ start: 0, end: 1 });

        const exists = existingRate && existingRate.length > 0;
        const oldRate = exists ? existingRate[0].getValue('exchangerate') : null;

        const newRate = record.create({ type: 'currencyrate', isDynamic: true });
        newRate.setValue({ fieldId: 'basecurrency', value: baseId });
        newRate.setValue({ fieldId: 'transactioncurrency', value: currencyId });
        newRate.setValue({ fieldId: 'effectivedate', value: new Date() });
        newRate.setValue({ fieldId: 'exchangerate', value: rate });
        const newId = newRate.save();

        const msg = exists
            ? `${label} Actualizado (De ${oldRate} a ${rate})`
            : `${label} Creado (Valor: ${rate})`;

        log.audit(`${label} Tipo de cambio`, msg);
        return msg;
    }

    // ======================================================
    // Ejecución principal del Scheduled Script
    // ======================================================
    const execute = () => {
        let action = '';
        try {
            if (!BANXICO_TOKEN) throw new Error('Token Banxico no configurado.');

            // Calcular fecha hábil de consulta (2 días hábiles antes)
            const today = new Date();
            let queryDate = subtractBusinessDays(today, 2);
            let formattedDate = formatDateForBanxico(queryDate);

            // 🔁 Intentar hasta 5 días atrás si no hay datos
            let validData = null;
            let retries = 0;

            while (!validData && retries < 5) {
                const url = `https://www.banxico.org.mx/SieAPIRest/service/v1/series/${SERIES.USD},${SERIES.EUR}/datos/${formattedDate}/${formattedDate}`;
                log.audit('Consultando Banxico', url);

                const response = https.get({
                    url,
                    headers: { 'Bmx-Token': BANXICO_TOKEN, 'Accept': 'application/json' }
                });

                if (response.code !== 200) throw new Error(`Error HTTP Banxico (${response.code})`);

                const data = JSON.parse(response.body);
                const usdSerie = data?.bmx?.series?.find(s => s.idSerie === SERIES.USD);
                const eurSerie = data?.bmx?.series?.find(s => s.idSerie === SERIES.EUR);

                const usd = usdSerie?.datos?.[0]?.dato;
                const eur = eurSerie?.datos?.[0]?.dato;

                if (usd && eur && !isNaN(parseFloat(usd)) && !isNaN(parseFloat(eur))) {
                    validData = {
                        usd: parseFloat(usd).toFixed(4),
                        eur: parseFloat(eur).toFixed(4),
                        date: new Date(queryDate)
                    };
                    break;
                } else {
                    retries++;
                    queryDate = subtractBusinessDays(queryDate, 1);
                    formattedDate = formatDateForBanxico(queryDate);
                    log.audit('No hay datos válidos, reintentando con', formattedDate);
                }
            }

            if (!validData) throw new Error('No se encontró tipo de cambio válido tras 5 intentos.');

            // Guardar tipos de cambio
            const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);

            action += upsertCurrencyRate(MXN_ID, USD_ID, validData.usd, 'USD', startOfDay, endOfDay) + '\n';
            action += upsertCurrencyRate(MXN_ID, EUR_ID, validData.eur, 'EUR', startOfDay, endOfDay) + '\n';

            // ✉️ Notificación
            const yyyy = validData.date.getFullYear();
            const mm = String(validData.date.getMonth() + 1).padStart(2, '0');
            const dd = String(validData.date.getDate()).padStart(2, '0');

            const htmlResult = `
                <div style="font-family: Arial, sans-serif;">
                    <h3>✅ Actualización automática de tipo de cambio Banxico - Sandbox</h3>
                    <p><b>Fecha Banxico:</b> ${dd}-${mm}-${yyyy}</p>
                    <table border="1" cellpadding="6" style="border-collapse:collapse; border: 1px solid #ccc;">
                        <thead style="background-color:#f4f4f4;">
                            <tr><th>Moneda</th><th>Tipo de Cambio (MXN)</th></tr>
                        </thead>
                        <tbody>
                            <tr><td>USD</td><td style="text-align:center;">${validData.usd}</td></tr>
                            <tr><td>EUR</td><td style="text-align:center;">${validData.eur}</td></tr>
                        </tbody>
                    </table>
                    <br>
                    <p><b>Acciones realizadas:</b></p>
                    <pre style="background:#f7f7f7; padding:10px; border-radius:5px;">${action}</pre>
                    <p style="font-size:12px; color:#666;">Script ejecutado automáticamente por tarea programada Banxico.</p>
                </div>
            `;

            email.send({
                author: -5,
                recipients: NOTIFY_EMAILS,
                subject: `Tipo de cambio actualizado ${dd}-${mm}-${yyyy}-Sandbox`,
                body: htmlResult
            });

            log.audit('Correo enviado correctamente', NOTIFY_EMAILS);

        } catch (e) {
            log.error('Error en actualización Banxico', e);
            email.send({
                author: -5,
                recipients: NOTIFY_EMAILS,
                subject: '❌ Error en actualización de tipo de cambio Banxico',
                body: `Se produjo un error durante la ejecución:<br><b>${e.message || e}</b>`
            });
        }
    };

    return { execute };
});
