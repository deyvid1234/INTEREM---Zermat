/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 */
define(['N/https', 'N/ui/serverWidget', 'N/log', 'N/search', 'N/format', 'N/email', 'N/record'],
(https, ui, log, search, format, email, record) => {

    const BANXICO_TOKEN = 'bb312a2d4101629d2832141bfa77fe0374d52c6584ecd5fc8a7cbea5548c19a6';
    const NOTIFY_EMAIL = 'cguerrero@zermat.com.mx'; 

    const SERIES = {
        USD: 'SF43718', // FIX USD/MXN
        EUR: 'SF46410'  // EUR/MXN
    };

    const MXN_ID = 1; // MXN
    const USD_ID = 2; // USD
    const EUR_ID = 4; // EUR

    // ======================================================
    // 📅 Feriados oficiales México (puedes ampliar esta lista)
    // ======================================================
    const HOLIDAYS_MX = [
        '2025-01-01', // Año Nuevo
        '2025-02-03', // Día de la Constitución
        '2025-03-17', // Natalicio Benito Juárez
        '2025-05-01', // Día del Trabajo
        '2025-09-16', // Independencia
        '2025-11-17', // Revolución Mexicana
        '2025-12-25'  // Navidad
    ];

    // ======================================================
    // Funciones auxiliares de fecha
    // ======================================================
    function isHoliday(date) {
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        return HOLIDAYS_MX.includes(`${yyyy}-${mm}-${dd}`);
    }

    function subtractBusinessDays(baseDate, daysToSubtract) {
        const d = new Date(baseDate);
        let daysLeft = daysToSubtract;

        while (daysLeft > 0) {
            d.setDate(d.getDate() - 1);
            const day = d.getDay();
            if (day >= 1 && day <= 5 && !isHoliday(d)) {
                daysLeft--;
            }
        }

        // Si cae en sábado, domingo o feriado, retrocede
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

    // ======================================================
    // Crear o reemplazar tipo de cambio
    // ======================================================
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

        const newRate = record.create({
            type: 'currencyrate',
            isDynamic: true
        });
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
    // Suitelet principal
    // ======================================================
    const onRequest = (context) => {
        const form = ui.createForm({ title: 'Prueba de Conexión — Tipos de Cambio DOF (Banxico)' });
        let action = '';

        try {
            if (!BANXICO_TOKEN) throw new Error('Token Banxico no configurado.');

            // ======================================================
            // 🧮 Determinar la fecha hábil válida (2 días hábiles atrás)
            // ======================================================
            const today = new Date();
            const queryDate = subtractBusinessDays(today, 2);
            let formattedDate = formatDateForBanxico(queryDate);

            // ======================================================
            // Intentar obtener datos válidos (máx 5 días atrás)
            // ======================================================
            let validData = null;
            let retries = 0;

            while (!validData && retries < 5) {
                const BANXICO_URL = `https://www.banxico.org.mx/SieAPIRest/service/v1/series/${SERIES.USD},${SERIES.EUR}/datos/${formattedDate}/${formattedDate}`;
                log.audit('Consultando Banxico', BANXICO_URL);

                const response = https.get({
                    url: BANXICO_URL,
                    headers: { 'Bmx-Token': BANXICO_TOKEN, 'Accept': 'application/json' }
                });

                if (response.code !== 200) throw new Error(`Error HTTP Banxico (${response.code})`);

                const data = JSON.parse(response.body);
                const usdSeries = data?.bmx?.series?.find(s => s.idSerie === SERIES.USD);
                const eurSeries = data?.bmx?.series?.find(s => s.idSerie === SERIES.EUR);

                const usd = usdSeries?.datos?.[0]?.dato;
                const eur = eurSeries?.datos?.[0]?.dato;

                if (usd && eur && !isNaN(parseFloat(usd)) && !isNaN(parseFloat(eur))) {
                    validData = { usd: parseFloat(usd).toFixed(4), eur: parseFloat(eur).toFixed(4), date: queryDate };
                    break;
                } else {
                    // Retrocede al último día hábil anterior
                    retries++;
                    queryDate.setDate(queryDate.getDate() - 1);
                    while (queryDate.getDay() === 0 || queryDate.getDay() === 6 || isHoliday(queryDate)) {
                        queryDate.setDate(queryDate.getDate() - 1);
                    }
                    formattedDate = formatDateForBanxico(queryDate);
                    log.audit('Sin datos válidos, reintentando con fecha anterior', formattedDate);
                }
            }

            if (!validData) throw new Error('No se encontró tipo de cambio válido en Banxico tras 5 intentos.');

            // ======================================================
            // Guardar en NetSuite
            // ======================================================
            const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);

            action += upsertCurrencyRate(MXN_ID, USD_ID, validData.usd, 'USD', startOfDay, endOfDay) + '\n';
            action += upsertCurrencyRate(MXN_ID, EUR_ID, validData.eur, 'EUR', startOfDay, endOfDay) + '\n';

            // ======================================================
            // Reporte HTML
            // ======================================================
            const yyyy = validData.date.getFullYear();
            const mm = String(validData.date.getMonth() + 1).padStart(2, '0');
            const dd = String(validData.date.getDate()).padStart(2, '0');

            const htmlResult = `
                <div style="font-family: Arial; margin-top: 15px;">
                    <h3>✅ Conexión exitosa con Banxico (DOF)</h3>
                    <p><b>Fecha de tipo de cambio DOF:</b> ${dd}-${mm}-${yyyy}</p>
                    <table border="1" cellpadding="6" style="border-collapse:collapse;">
                        <thead style="background-color:#f4f4f4;">
                            <tr><th>Moneda</th><th>Tipo de Cambio (MXN)</th></tr>
                        </thead>
                        <tbody>
                            <tr><td>USD</td><td style="text-align:center;">${validData.usd}</td></tr>
                            <tr><td>EUR</td><td style="text-align:center;">${validData.eur}</td></tr>
                        </tbody>
                    </table>
                    <pre style="background:#f7f7f7; padding:10px;">${action}</pre>
                    <p style="font-size:12px; color:#555;">
                        Este mensaje fue generado automáticamente por el script de actualización de tipos de cambio (Banxico).
                    </p>
                </div>
            `;

            const subject = `Tipo de cambio USD/MXN y EUR/MXN actualizado: ${dd}-${mm}-${yyyy}`;
            email.send({ author: -5, recipients: NOTIFY_EMAIL, subject, body: htmlResult });
            log.audit('Correo enviado a', NOTIFY_EMAIL);

            form.addField({
                id: 'custpage_result',
                type: ui.FieldType.INLINEHTML,
                label: 'Resultado'
            }).defaultValue = htmlResult;

        } catch (e) {
            log.error('Error al consultar Banxico', e);
            form.addField({
                id: 'custpage_error',
                type: ui.FieldType.INLINEHTML,
                label: 'Error'
            }).defaultValue = `<p style="color:red;">❌ ${e.message || e}</p>`;
        }

        context.response.writePage(form);
    };

    return { onRequest };
});
