/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */

define([
    'N/search',
    'N/url',
    'N/format',
    'N/record',
    'N/runtime',
    'N/log'
], (
    search,
    url,
    format,
    record,
    runtime,
    log
) => {

    // =========================================================
    // CONFIGURACION
    // =========================================================

    const BATCH_SIZE = 20;
    const MIN_GOVERNANCE = 300;

    // =========================================================
    // ESCAPAR HTML
    // =========================================================

    const escapeHtml = (text) => {

        if (
            text === null ||
            text === undefined
        ) {
            return '';
        }

        return String(text)

            .replace(/&/g, '&amp;')

            .replace(/</g, '&lt;')

            .replace(/>/g, '&gt;')

            .replace(/"/g, '&quot;')

            .replace(/'/g, '&#039;');
    };


    // =========================================================
    // ON REQUEST
    // =========================================================

    const onRequest = (context) => {

        const { request, response } = context;

        // =====================================================
        // PARAMETROS
        // =====================================================

        const country = request.parameters.country || '';
        const startDate = request.parameters.startDate || '';
        const endDate = request.parameters.endDate || '';
        const orderNum = request.parameters.salesOrder || '';

        log.debug('Parámetros Recibidos', {
            country,
            startDate,
            endDate,
            orderNum
        });

        // =====================================================
        // URL PRINCIPAL
        // =====================================================

        const detailSuiteletUrl = url.resolveScript({
            scriptId: 'customscript_sl_pantalla_principal',
            deploymentId: 'customdeploy_sl_pantalla_principal',
            returnExternalUrl: false
        });

        // =====================================================
        // URL REPORTE
        // =====================================================

        const reportSuiteletUrl = url.resolveScript({
            scriptId: 'customscript_sl_pantalla_reporte',
            deploymentId: 'customdeploy_sl_pantalla_reporte',
            returnExternalUrl: false
        });

        // =====================================================
        // EJECUTAR BUSQUEDA
        // =====================================================

        let itemsList = [];

        if (country && startDate && endDate) {

            itemsList = runSalesOrderRecordLoading(
                country,
                startDate,
                endDate,
                orderNum
            );
        }

        // =====================================================
        // HTML
        // =====================================================

        const html = `
<!DOCTYPE html>
<html lang="es">

<head>

    <meta charset="UTF-8">

    <title>
        Desglose de Líneas de Órdenes
    </title>

    <!-- TAILWIND -->

    <script src="https://cdn.tailwindcss.com"></script>

    <!-- SWEET ALERT -->

    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>

    <!-- JQUERY -->

    <script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>

    <!-- DATATABLES -->

    <link
        rel="stylesheet"
        href="https://cdn.datatables.net/1.13.8/css/jquery.dataTables.min.css"
    />

    <script src="https://cdn.datatables.net/1.13.8/js/jquery.dataTables.min.js"></script>
        <!-- XLSX -->

    <script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>

    <!-- FILE SAVER -->

    <script src="https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js"></script>
    <script>
    window.addEventListener('pageshow', function () {

        // limpia cualquier swal residual
        if (window.Swal) {
            Swal.close();
        }

        // elimina overlays sobrantes
        document
            .querySelectorAll('.swal2-container')
            .forEach(el => el.remove());

        // restaura scroll/body
        document.body.classList.remove(
            'swal2-shown',
            'swal2-height-auto',
            'swal2-no-backdrop'
        );

        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
    });
</script>
    <!-- ESTILOS -->

    <style>

        body{
            background:#f4f7fb;
            font-family:Inter,sans-serif;
        }

        .fade-in{
            animation:fadeIn .4s ease;
        }

        @keyframes fadeIn{

            from{
                opacity:0;
                transform:translateY(10px);
            }

            to{
                opacity:1;
                transform:translateY(0);
            }
        }

        table.dataTable{
            border-collapse:collapse !important;
            width:100% !important;
        }

        table.dataTable thead th{
            background:#0f2d6b !important;
            color:white !important;
            border:none !important;
            font-size:12px !important;
            padding:14px 10px !important;
            white-space:nowrap !important;
        }

        table.dataTable tbody td{
            border-color:#e5e7eb !important;
            padding:12px 10px !important;
            vertical-align:top !important;
            font-size:13px !important;
        }

        .dataTables_wrapper{
            padding-top:10px;
        }

        .dataTables_filter{
            margin-bottom:15px;
        }

        .dataTables_filter input{
            border:1px solid #d1d5db !important;
            border-radius:10px !important;
            padding:6px 12px !important;
            margin-left:8px !important;
            background:white !important;
        }

        .dataTables_length select{
            border:1px solid #d1d5db !important;
            border-radius:10px !important;
            padding:4px 10px !important;
            background:white !important;
        }

        .dataTables_scrollBody{
            border-bottom:1px solid #e5e7eb !important;
        }

 .desc-column{

    min-width:450px !important;

    max-width:450px !important;

    width:450px !important;

    white-space:normal !important;

    overflow-wrap:anywhere !important;

    word-break:break-word !important;

    line-height:1.4 !important;
}

        .nowrap{
            white-space:nowrap !important;
        }

        .center{
            text-align:center !important;
        }

        .right{
            text-align:right !important;
        }

   .dt-buttons-custom{
    display:flex;
    flex-wrap:wrap;
    gap:14px;
    margin-bottom:28px;
    align-items:center;
}

.custom-btn{
    position:relative;
    border:none;
    padding:12px 22px;
    border-radius:16px;
    font-weight:700;
    font-size:14px;
    letter-spacing:.2px;
    cursor:pointer;
    transition:all .25s ease;
    color:white;
    display:flex;
    align-items:center;
    justify-content:center;
    gap:8px;
    box-shadow:
        0 10px 20px rgba(0,0,0,.10),
        inset 0 1px 0 rgba(255,255,255,.15);
}

.custom-btn:hover{
    transform:translateY(-2px);
    box-shadow:
        0 14px 24px rgba(0,0,0,.15),
        inset 0 1px 0 rgba(255,255,255,.18);
}

.custom-btn:active{
    transform:scale(.98);
}

.btn-primary{
    background:linear-gradient(
        135deg,
        #2563eb,
        #1d4ed8
    );
}

.btn-secondary{
    background:linear-gradient(
        135deg,
        #6b7280,
        #4b5563
    );
}

.btn-success{
    background:linear-gradient(
        135deg,
        #c5222a,
        #d44646
    );
}

.btn-back{
    background:linear-gradient(
        135deg,
        #64748b,
        #334155
    );
}

        .table-container{
            overflow-x:auto;
        }

        .table-container::-webkit-scrollbar{
            height:10px;
        }

        .table-container::-webkit-scrollbar-thumb{
            background:#cbd5e1;
            border-radius:999px;
        }

    </style>

</head>

<body class="min-h-screen p-6 lg:p-10">

    <div class="max-w-[98%] mx-auto fade-in">

        <!-- HEADER -->

        <div class="
            bg-white
            rounded-3xl
            shadow-2xl
            p-8
            mb-8
            flex
            flex-col
            md:flex-row
            justify-between
            items-center
            gap-4
        ">

            <div>

                <h1 class="text-3xl font-black text-gray-800">
                    Desglose de artículos por orden 🔎
                </h1>

         

            </div>

        </div>

        ${country ? `
            <div class="
                mb-4
                text-gray-600
                font-medium
                px-2
            ">

                Líneas encontradas:

                <span class="text-blue-600 font-bold">
                    ${itemsList.length}
                </span>

            </div>
        ` : ''}

        <!-- TABLA -->

        <div class="bg-white rounded-3xl shadow-2xl p-6">

            <!-- BOTONES -->
        <div class="dt-buttons-custom">

    <button
        type="button"
        id="btnSelectAll"
        class="custom-btn btn-primary"
    >
        ✓ Marcar Todo
    </button>

    <button
        type="button"
        id="btnUnselectAll"
        class="custom-btn btn-secondary"
    >
        ✕ Desmarcar
    </button>

    <button
        type="button"
        id="btnProcess"
        class="custom-btn btn-success"
    >
        ⚡ Procesar Seleccionadas
    </button>

    <button
        type="button"
        id="btnExcel"
        class="custom-btn"
        style="
            background:linear-gradient(
                135deg,
                #16a34a,
                #166534
            );
        "
    >
        📗 Generar Excel
    </button>

    <button
        type="button"
        id="btnBack"
        class="custom-btn btn-back"
    >
        ← Regresar
    </button>

</div>

            <!-- TABLA -->

            <div class="table-container">

                <table
                    id="ordersTable"
                    class="display"
                    style="width:100%"
                >

                    <thead>

                        <tr>

                            <th class="center">
                                <input
                                    type="checkbox"
                                    id="mainCheckbox"
                                >
                            </th>

                            <th class="center">
                                NO. PEDIDO
                            </th>

                            <th>
                                CÓDIGO
                            </th>

                            <th>
                                DESCRIPCIÓN
                            </th>

                            <th class="right">
                                CANTIDAD
                            </th>

                            <th class="right">
                                PRECIO
                            </th>

                            <th class="right">
                                IMPORTE
                            </th>

                            <th>
                                FRACCIÓN
                            </th>

                            <th>
                                ENVASE
                            </th>

                            <th>
                                CONTENIDO
                            </th>

                            <th>
                                OBSERVACIONES
                            </th>

                            <th class="center">
                                CONTENIDO L/KG
                            </th>

                            <th>
                                CONCEPTO
                            </th>

                            <th class="center">
                                CANTIDAD ADUANA
                            </th>

                            <th class="center">
                                VALOR UNITARIO
                            </th>

                            <th class="center">
                                CLAVE PRODUCTO
                            </th>

                            <th class="center">
                                CLAVE UM
                            </th>

                            <th class="center">
                                PESO NETO
                            </th>

                            <th class="center">
                                PESO BRUTO
                            </th>

                            <th class="center">
                                PALLETS
                            </th>

                        </tr>

                    </thead>

                    <tbody>

                        ${itemsList.length > 0

                ? itemsList.map(line => `

                                <tr>

                                    <td class="center nowrap">

                                        <input
                                            type="checkbox"
                                            class="rowCheckbox"
                                            value="${line.tranId}"
                                        >

                                    </td>

                                    <td class="
                                        center
                                        nowrap
                                        font-bold
                                        text-blue-900
                                    ">
                                        ${line.tranId}
                                    </td>

                                    <td class="
                                        nowrap
                                        text-gray-800
                                        font-medium
                                    ">
                                        ${line.itemCode}
                                    </td>

                                    <td
                                        class="
                                            desc-column
                                            text-gray-600
                                        "
                                        title="${line.description}"
                                    >
                                        ${line.description}
                                    </td>

                                    <td class="
                                        right
                                        nowrap
                                        font-semibold
                                        text-gray-700
                                    ">
                                        ${line.quantity}
                                    </td>

                                    <td class="
                                        right
                                        nowrap
                                        text-gray-600
                                    ">
                                        $ ${parseFloat(line.price || 0).toFixed(2)}
                                    </td>

                                    <td class="
                                        right
                                        nowrap
                                        font-bold
                                        text-gray-900
                                    ">
                                        $ ${parseFloat(line.amount || 0).toFixed(2)}
                                    </td>

                                    <td class="nowrap">
                                        ${line.fraccion}
                                    </td>

                                    <td class="nowrap">
                                        ${line.envase}
                                    </td>

                                    <td class="nowrap">
                                        ${line.contenido}
                                    </td>

                                    <td></td>

                                    <td class="center"></td>

                                    <td></td>

                                    <td class="center"></td>

                                    <td class="center"></td>

                                    <td class="center"></td>

                                    <td class="center"></td>

                                    <td class="center"></td>

                                    <td class="center"></td>

                                    <td class="center"></td>

                                </tr>

                            `).join('')

                : `

        <tr>

            <td class="center"></td>

            <td class="center text-gray-400 font-medium">
                ${country
                    ? 'No se encontraron líneas.'
                    : 'Ingrese filtros.'
                }
            </td>

            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>

        </tr>

    `
            }

                    </tbody>

                </table>

            </div>

        </div>

    </div>

    <!-- SCRIPTS -->

    <script>

        function clearFilters(){

            window.location.href='${detailSuiteletUrl}';
        }

        $(document).ready(function () {

            const table = $('#ordersTable').DataTable({

                scrollX: true,

                scrollCollapse: true,

                paging: true,

                searching: true,

                ordering: true,

                info: true,

                autoWidth: false,

                pageLength: 25,

                fixedHeader: true,

                language: {

                    search: 'Buscar:',

                    lengthMenu:
                        'Mostrar _MENU_ registros',

                    info:
                        'Mostrando _START_ a _END_ de _TOTAL_ registros',

                    infoEmpty:
                        'Sin registros disponibles',

                    zeroRecords:
                        'No se encontraron resultados',

                    paginate: {
                        first: 'Primero',
                        last: 'Último',
                        next: '→',
                        previous: '←'
                    }
                },

             columnDefs: [

    {
        targets: 0,
        width: '50px',
        className: 'center nowrap'
    },

    {
        targets: 1,
        className: 'center nowrap'
    },

    {
        targets: 2,
        className: 'nowrap'
    },

    {
        targets: 3,
        width: '450px',
        className: 'desc-column'
    },

    {
        targets: [4,5,6],
        className: 'right nowrap'
    },

    {
        targets: [7,8,9],
        className: 'nowrap'
    },

    {
        targets: [
            10,11,12,13,14,
            15,16,17,18,19
        ],
        className: 'center'
    }
]
            });

            // =========================================
            // MARCAR TODO
            // =========================================

            $('#btnSelectAll').on('click', function () {

                $('.rowCheckbox').prop(
                    'checked',
                    true
                );

                $('#mainCheckbox').prop(
                    'checked',
                    true
                );
            });

            // =========================================
            // DESMARCAR TODO
            // =========================================

            $('#btnUnselectAll').on('click', function () {

                $('.rowCheckbox').prop(
                    'checked',
                    false
                );

                $('#mainCheckbox').prop(
                    'checked',
                    false
                );
            });

            // =========================================
            // CHECKBOX PRINCIPAL
            // =========================================

             // =========================================
            // REGRESAR
            // =========================================

            $('#btnBack').on('click', function () {

                window.location.href =
                    '${detailSuiteletUrl}';
            });

            // =========================================
            // PROCESAR SELECCIONADOS
            // =========================================

// =========================================
// GENERAR EXCEL
// =========================================

$('#btnExcel').on('click', function () {

    Swal.fire({
        title: 'Generando Excel...',
        text: 'Por favor espere',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });

    try {

        const excelData = [];

        // =====================================
        // HEADERS
        // =====================================

        excelData.push([
            'NO. PEDIDO',
            'CÓDIGO',
            'DESCRIPCIÓN',
            'CANTIDAD',
            'PRECIO',
            'IMPORTE',
            'FRACCIÓN',
            'ENVASE',
            'CONTENIDO',
            'OBSERVACIONES',
            'CONTENIDO L/KG',
            'CONCEPTO',
            'CANTIDAD ADUANA',
            'VALOR UNITARIO',
            'CLAVE PRODUCTO',
            'CLAVE UM',
            'PESO NETO',
            'PESO BRUTO',
            'PALLETS'
        ]);

        // =====================================
        // ROWS
        // =====================================

        table.rows({ search: 'applied' }).every(function () {

            const row = this.data();

            excelData.push([

                row[1],

                row[2],

                $('<div>').html(row[3]).text(),

                row[4],

                row[5],

                row[6],

                row[7],

                row[8],

                row[9],

                '',

                '',

                '',

                '',

                '',

                '',

                '',

                '',

                '',

                ''
            ]);
        });

        // =====================================
        // WORKBOOK
        // =====================================

        const wb = XLSX.utils.book_new();

        const ws = XLSX.utils.aoa_to_sheet(excelData);

        // =====================================
        // ANCHOS DE COLUMNAS
        // =====================================

        ws['!cols'] = [

            { wch: 18 },
            { wch: 18 },
            { wch: 60 },
            { wch: 14 },
            { wch: 14 },
            { wch: 16 },
            { wch: 18 },
            { wch: 18 },
            { wch: 18 },
            { wch: 25 },
            { wch: 18 },
            { wch: 25 },
            { wch: 20 },
            { wch: 20 },
            { wch: 20 },
            { wch: 18 },
            { wch: 18 },
            { wch: 18 },
            { wch: 14 }
        ];

        // =====================================
        // ESTILOS HEADER
        // =====================================

        const range = XLSX.utils.decode_range(ws['!ref']);

        for (let C = range.s.c; C <= range.e.c; ++C) {

            const cellAddress = XLSX.utils.encode_cell({
                r: 0,
                c: C
            });

            if (!ws[cellAddress]) continue;

            ws[cellAddress].s = {

                font: {
                    bold: true,
                    color: { rgb: "FFFFFF" },
                    sz: 12
                },

                fill: {
                    fgColor: { rgb: "1E3A8A" }
                },

                alignment: {
                    horizontal: "center",
                    vertical: "center",
                    wrapText: true
                }
            };
        }

        // =====================================
        // BORDES Y WRAP
        // =====================================

        for (let R = 1; R <= range.e.r; ++R) {

            for (let C = 0; C <= range.e.c; ++C) {

                const cellAddress = XLSX.utils.encode_cell({
                    r: R,
                    c: C
                });

                if (!ws[cellAddress]) continue;

                ws[cellAddress].s = {

                    alignment: {
                        vertical: "top",
                        wrapText: true
                    }
                };
            }
        }

        // =====================================
        // AGREGAR HOJA
        // =====================================

        XLSX.utils.book_append_sheet(
            wb,
            ws,
            'Reporte'
        );

      // =====================================
// EXPORTAR
// =====================================

XLSX.writeFile(
    wb,
    'Desglose_Ordenes.xlsx'
);

// =====================================
// CERRAR LOADER
// =====================================

Swal.close();

// =====================================
// ESPERAR UN MOMENTO
// =====================================

setTimeout(() => {

    Swal.fire({
        icon: 'success',
        title: 'Excel generado',
        text: 'El archivo fue descargado correctamente',
        confirmButtonColor: '#16a34a'
    });

}, 300);

    } catch (e) {

        console.error(e);

        Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'No se pudo generar el Excel'
        });
    }
});

  $('#btnProcess').on('click', function () {

    const selectedLines = [];

    // =====================================
    // RECORRER CHECKBOXES
    // =====================================

    $('.rowCheckbox:checked').each(function () {

        const row = $(this).closest('tr');

        const rowData = table.row(row).data();

        selectedLines.push({

            tranId:
                rowData[1],

            itemCode:
                rowData[2],

            description:
                $('<div>').html(rowData[3]).text(),

            quantity:
                rowData[4],

            price:
                rowData[5],

            amount:
                rowData[6],

            fraccion:
                rowData[7],

            envase:
                rowData[8],

            contenido:
                rowData[9]
        });
    });

    // =====================================
    // VALIDAR
    // =====================================

    if (selectedLines.length === 0) {

        Swal.fire({
            icon: 'warning',
            title: 'Sin selección',
            text: 'Seleccione al menos una línea.'
        });

        return;
    }

    // =====================================
    // LOADING
    // =====================================

    Swal.fire({
        title: 'Generando reporte...',
        text: 'Por favor espere',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });

    // =====================================
    // OBJETO COMPLETO
    // =====================================

    const payload = {

        country: '${country}',

        lines: selectedLines
    };

    // =====================================
    // PARAMS
    // =====================================

    const params = new URLSearchParams();

    params.append(
        'payload',
        JSON.stringify(payload)
    );

    // =====================================
    // REDIRECT
    // =====================================

    setTimeout(() => {

        window.location.href =
            '${reportSuiteletUrl}&' +
            params.toString();

    }, 300);

});

        });

    </script>

</body>

</html>
        `;

        response.write(html);
    };

    // =========================================================
    // RECORD LOAD OPTIMIZADO
    // =========================================================

    const runSalesOrderRecordLoading = (
        country,
        startDate,
        endDate,
        orderNum
    ) => {

        const results = [];

        const formattedStart = formatNetSuiteDate(startDate);
        const formattedEnd = formatNetSuiteDate(endDate);

        // =====================================================
        // FILTROS
        // =====================================================

        const filters = [
            ['type', 'anyof', 'SalesOrd'],
            'AND',
            ['mainline', 'is', 'T']
        ];

        if (startDate && endDate) {
            filters.push('AND');
            filters.push(['trandate', 'within', formattedStart, formattedEnd]);
        }

        if (country) {
            filters.push('AND');
            filters.push(['billingaddress.country', 'anyof', country]);
        }

        if (orderNum) {
            filters.push('AND');
            filters.push(['internalid', 'anyof', orderNum]);
        }

        // =====================================================
        // SEARCH
        // =====================================================

        const soSearch = search.create({
            type: search.Type.SALES_ORDER,
            filters,
            columns: [
                'internalid',
                'tranid',
                'custbody_so_comercio_data'
            ]
        });

        soSearch.run().each(result => {

            const tranId = result.getValue('tranid');

            const jsonData =
                result.getValue('custbody_so_comercio_data') || '[]';

            let lines = [];

            try {
                lines = JSON.parse(jsonData);
            } catch (e) {
                log.error('JSON inválido SO ' + tranId, e);
                lines = [];
            }

            lines.forEach(line => {

                results.push({
                    tranId,
                    itemCode: line.item || '',
                    description: line.description || line.item || '',
                    quantity: line.quantity || 0,
                    price: line.price || 0,
                    amount: line.amount || 0,
                    fraccion: line.fraccion || '-',
                    envase: line.envase || '-',
                    contenido: line.contenido || '-'
                });
            });

            return true;
        });

        return results;
    };

    // =========================================================
    // FORMATEAR FECHA
    // =========================================================

    const formatNetSuiteDate = (dateString) => {

        const parts = dateString.split('-');

        const dateObj = new Date(
            parts[0],
            parts[1] - 1,
            parts[2]
        );

        return format.format({

            value: dateObj,

            type: format.Type.DATE
        });
    };

    return {
        onRequest
    };

});