/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */

define(['N/url'], (url) => {

    const onRequest = (context) => {

        const payload =
            JSON.parse(
                context.request.parameters.payload || '{}'
            );

        const country =
            payload.country || '';

        const lines =
            payload.lines || [];

        log.debug('country', country);

        log.debug('lines', lines);

        const mainSuitelet = url.resolveScript({
            scriptId: 'customscript_sl_pantalla_principal',
            deploymentId: 'customdeploy_sl_pantalla_principal',
            returnExternalUrl: false
        });

        const COUNTRY_NAMES = {
            USA: 'Estados Unidos',
            BO: 'Bolivia',
            PA: 'Panamá',
            NI: 'Nicaragua',
            CR: 'Costa Rica',
            SV: 'El Salvador',
            GT: 'Guatemala',
            HN: 'Honduras',
            PR: 'Puerto Rico'
        };

        const COUNTRY_ISO = {
            USA: 'us',
            BO: 'bo',
            PA: 'pa',
            NI: 'ni',
            CR: 'cr',
            SV: 'sv',
            GT: 'gt',
            HN: 'hn',
            PR: 'pr'
        };

        const COUNTRY_DATA = {

            USA: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '00875 - ZERMAT INTERNACIONAL S.A. INC',
                    idFiscal: '980666829',
                    domicilio: 'WEST T.C. JESTER BLVD, 3516, HOUSTON, TX, US CP: 77018'
                },

                destinatario: {
                    nombre: 'ZERMAT USA INC.',
                    idFiscal: '760541779',
                    domicilio: 'WEST T.C. JESTER BLVD, 3540, HOUSTON, TX, US CP: 77018',
                    pedido: ''
                }
            },

            BO: {

                receptor: {
                    via: 'Marítimo',
                    cliente: '00991 - PERFUMES Y COSMETICOS ANDINOS, S.R.L.',
                    idFiscal: '1013319027',
                    domicilio: 'AVENIDA ANA BARBA No 361, UV:008, MZ:018 BARRIO MILITAR SANTA CRUZ, SANTA CRUZ, BO, BOLIVIA'
                },

                destinatario: {
                    nombre: 'PERFUMES Y COSMETICOS ANDINOS, S.R.L.',
                    idFiscal: '1013319027',
                    domicilio: 'AVENIDA ANA BARBA No 361, UV:008, MZ:018 BARRIO MILITAR SANTA CRUZ, SANTA CRUZ, BO, BOLIVIA',
                    pedido: ''
                }
            },

            NI: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '11393 - ABC LOGISTICA S.A.',
                    idFiscal: '81114212442859',
                    domicilio: 'PLANTA BAJA TORRE SUR DEL P.H. BRISAS DE SAN FERNANDO, VÍA ESPAÑA, CORREGIMIENTO DE PUEBLO NUEVO, PANAMA, PANAMA, PA'
                },

                destinatario: {
                    nombre: 'ZERMAT DE NICARAGUA, S.A.',
                    idFiscal: 'J0310000005834',
                    domicilio: 'SHELL PLAZA EL SOL, 1 1/2 c AL SUR, MANO DERECHA, RESIDENCIAL LOS ROBLES, MANAGUA, MANAGUA, NIC',
                    pedido: ''
                }
            },

            PA: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '00841 - ZERMAT PANAMA, S.A.',
                    idFiscal: '52677-2-325263 DV97',
                    domicilio: 'VIA PANAMERICANA OFIBODEGAS 8 Y 9, SALIENDO DEL CORREDOR SUR DESPUES DEL HOTEL RIANDE AEROPUERTO TOCUMEN, PANAMA, PANAMA, PA'
                },

                destinatario: {
                    nombre: 'ZERMAT PANAMA, S.A.',
                    idFiscal: '52677-2-325263 DV97',
                    domicilio: 'VIA PANAMERICANA OFIBODEGAS 8 Y 9, SALIENDO DEL CORREDOR SUR DESPUES DEL HOTEL RIANDE AEROPUERTO TOCUMEN, PANAMA, PANAMA, PA',
                    pedido: ''
                }
            },

            CR: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '00863 - LOGISTICA MULTIMARCAS, S.A.',
                    idFiscal: '18091861706904DV60',
                    domicilio: 'CALLE 51 AVENIDA MANUEL MARIA ICAZA, EDIFICIO MAGNA CORP OFICINA 422, CORREGIMIENTO DE BELLA VISTA, URBANIZACION OBARRIO, PANAMA, PANAMA, PA'
                },

                destinatario: {
                    nombre: 'CORPORACION ZERMAT DE COSTA RICA SA',
                    idFiscal: '3101233724',
                    domicilio: 'SAN JOSE, TORRE 4, PISO 2, OFICENTRO EJECUTIVO LA SABANA, SAN JOSE, SAN JOSE, CR CP: 10108',
                    pedido: ''
                }
            },

            SV: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '16400 - INBOZ S.A. DE C.V.',
                    idFiscal: '0614-270219-101-8',
                    domicilio: 'EUCALIPTO #239, COLONIA LAS MERCEDES, SAN SALVADOR, SAN SALVADOR, SV'
                },

                destinatario: {
                    nombre: 'INBOZ S.A. DE C.V.',
                    idFiscal: '0614-270219-101-8',
                    domicilio: 'EUCALIPTO #239, COLONIA LAS MERCEDES, SAN SALVADOR, SAN SALVADOR, SV',
                    pedido: ''
                }
            },

            GT: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '5313 - PRODUCTOS SELECTOS DE PERFUMERIA GUATEMALA, S.A.',
                    idFiscal: '68274017',
                    domicilio: '6A AVENIDA 0-60 ZONA 4, LOCAL 126, GRAN CENTRO COMERCIAL ZONA 4, GUATEMALA, GUATEMALA, GT'
                },

                destinatario: {
                    nombre: 'PRODUCTOS SELECTOS DE PERFUMERIA GUATEMALA, S.A.',
                    idFiscal: '68274017',
                    domicilio: '6A AVENIDA 0-60 ZONA 4, LOCAL 126, GRAN CENTRO COMERCIAL ZONA 4, GUATEMALA, GUATEMALA, GT',
                    pedido: ''
                }
            },

            HN: {

                receptor: {
                    via: 'Terrestre',
                    cliente: '00839 - CORPORACION BELLEZA JUVENIL, S.A. DE C.V.',
                    idFiscal: '05019007073000',
                    domicilio: '4TA CALLE AL FONDO DEL REDONDEL, CONTIGUO A HOTEL CORDILLERA BOUTIQUE LOS ARCOS, SAN PEDRO SULA, SAN PEDRO SULA, HN'
                },

                destinatario: {
                    nombre: 'CORPORACION BELLEZA JUVENIL S.A. DE C.V.',
                    idFiscal: '05019007073000',
                    domicilio: '4TA CALLE AL FONDO DEL REDONDEL, CONTIGUO A HOTEL CORDILLERA BOUTIQUE LOS ARCOS, SAN PEDRO SULA, SAN PEDRO SULA, HN',
                    pedido: ''
                }
            },

            PR: {

                receptor: {
                    via: 'Marítimo',
                    cliente: '11213 - D.H. DISTRIBUTORS, INC.',
                    idFiscal: '66-0639392',
                    domicilio: 'CARR 189, KM 2.5, CAGUAS, CAGUAS, PR CP: 00725'
                },

                destinatario: {
                    nombre: 'D.H. DISTRIBUTORS, INC.',
                    idFiscal: '66-0639392',
                    domicilio: 'CARR 189, KM 2.5, CAGUAS, CAGUAS, PR CP: 00725',
                    pedido: ''
                }
            }

        };



        const countryName =
            COUNTRY_NAMES[country] ||
            'País no identificado';

        const countryISO =
            COUNTRY_ISO[country] ||
            'un';

        var countryData = COUNTRY_DATA[country]

        // bandera HD
        const countryFlagUrl =
            `https://flagcdn.com/w320/${countryISO}.png`;

        // =========================
        // GROUPED DATA
        // =========================
        const groupedLines = {};

        (lines || []).forEach((line, index) => {

            const tranId = line.tranId || 'SIN_PEDIDO';

            if (!groupedLines[tranId]) {
                groupedLines[tranId] = [];
            }

            groupedLines[tranId].push({
                caja: String(index + 1),
                codigo: line.itemCode || '',
                descripcion: [
                    line.description,
                    line.envase,
                    line.contenido
                ].filter(Boolean).join(' - '),
                cantidad: line.quantity || '0',
                peso: line.weight || '0.00',
                pallet: String(Math.floor(index / 10) + 1)
            });
        });
        // =========================
        // TOTAL DATA
        // =========================
        const totalLines = Object.keys(groupedLines).map((tranId) => {

            const currentLines = groupedLines[tranId];

            // =====================================
            // TOTALES
            // =====================================

            let pesoNeto = 0;
            let pesoBruto = 0;
            let piezas = 0;
            let valor = 0;

            currentLines.forEach(line => {

                const peso =
                    parseFloat(
                        String(line.peso).replace(/,/g, '')
                    ) || 0;

                const cantidad =
                    parseFloat(
                        String(line.cantidad).replace(/,/g, '')
                    ) || 0;

                pesoNeto += peso;

                // ejemplo:
                // bruto = neto + 5%
                pesoBruto += (peso * 1.05);

                piezas += cantidad;

                // ejemplo:
                // valor ficticio por pieza
                valor += (cantidad * 3.5);
            });

            // =====================================
            // PALLETS ÚNICOS
            // =====================================

            const pallets =
                new Set(
                    currentLines.map(l => l.pallet)
                ).size;

            return {

                pedido: tranId,

                descripcion:
                    currentLines[0]?.descripcion || '',

                factura:
                    'FACT_' + tranId,

                pesoNeto:
                    pesoNeto.toLocaleString('en-US', {
                        minimumFractionDigits: 2
                    }),

                pesoBruto:
                    pesoBruto.toLocaleString('en-US', {
                        minimumFractionDigits: 2
                    }),

                cajas:
                    currentLines.length.toLocaleString('en-US'),

                pallets:
                    pallets.toLocaleString('en-US'),

                piezas:
                    piezas.toLocaleString('en-US'),

                valor:
                    '$' + valor.toLocaleString('en-US', {
                        minimumFractionDigits: 2
                    })
            };

        });
        const GROUPED_SAFE = encodeURIComponent(JSON.stringify(groupedLines));
        const TOTAL_SAFE = encodeURIComponent(JSON.stringify(totalLines));
        const receptor = countryData.receptor;
        const destinatario = countryData.destinatario;

        const grandTotals = totalLines.reduce((acc, line) => {

            acc.pesoNeto += parseFloat(
                String(line.pesoNeto).replace(/,/g, '')
            ) || 0;

            acc.pesoBruto += parseFloat(
                String(line.pesoBruto).replace(/,/g, '')
            ) || 0;

            acc.cajas += parseFloat(
                String(line.cajas).replace(/,/g, '')
            ) || 0;

            acc.pallets += parseFloat(
                String(line.pallets).replace(/,/g, '')
            ) || 0;

            acc.piezas += parseFloat(
                String(line.piezas).replace(/,/g, '')
            ) || 0;

            acc.valor += parseFloat(
                String(line.valor)
                    .replace(/\$/g, '')
                    .replace(/,/g, '')
            ) || 0;

            return acc;

        }, {
            pesoNeto: 0,
            pesoBruto: 0,
            cajas: 0,
            pallets: 0,
            piezas: 0,
            valor: 0
        });

        const html = `
<!DOCTYPE html>
<html>

<head>

    <meta charset="UTF-8">

    <title>Dashboard Reportes</title>

    <script src="https://cdn.tailwindcss.com"></script>

    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>

    <script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>

    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>

    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js"></script>

    <style>

        body{
            background:#f4f7fb;
            font-family: Inter, sans-serif;
        }

        .fade-in{
            animation: fadeIn .4s ease;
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

        .custom-scroll::-webkit-scrollbar{
            height:10px;
            width:10px;
        }

        .custom-scroll::-webkit-scrollbar-thumb{
            background:#cbd5e1;
            border-radius:999px;
        }

        .table-header{
            background:#0f2d6b;
            color:white;
        }

    </style>

</head>

<body class="min-h-screen p-6 lg:p-10">

    <div class="max-w-[1800px] mx-auto fade-in">

        <!-- HEADER -->

        <div class="
            bg-white
            rounded-3xl
            shadow-2xl
            p-8
            flex
            flex-col
            lg:flex-row
            lg:justify-between
            lg:items-center
            gap-6
            mb-8
        ">

            <div class="flex items-center gap-5">
                <div class="
                    w-20
                    h-20
                    rounded-3xl
                    bg-white
                    flex
                    items-center
                    justify-center
                    overflow-hidden
                    border
                    border-gray-200
                    shadow-md
                ">

                    <img
                        src="${countryFlagUrl}"
                        alt="${countryName}"
                        class="
                            w-full
                            h-full
                            object-cover
                        "
                    />

                </div>

                <div>

                    <h1 class="text-4xl font-black text-gray-800">
                        Reporte ${countryName}
                    </h1>

                    <p class="text-gray-500 mt-2 text-lg">
                        Dashboard de reportes fiscales y logísticos
                    </p>

                </div>

            </div>

      <div class="flex flex-wrap gap-4">

    <button
        onclick="goBack()"
        class="
            bg-gray-200
            hover:bg-gray-300
            transition
            text-gray-700
            px-6
            py-3
            rounded-2xl
            font-semibold
        "
    >
        Regresar
    </button>

    <button
        onclick="generateExcel()"
        class="
            bg-green-600
            hover:bg-green-700
            transition
            text-white
            px-6
            py-3
            rounded-2xl
            font-semibold
            shadow-lg
        "
    >
        📗 Generar Excel
    </button>

    <button
        onclick="generatePDF()"
        class="
            bg-red-600
            hover:bg-red-700
            transition
            text-white
            px-6
            py-3
            rounded-2xl
            font-semibold
            shadow-lg
        "
    >
        📄 Generar PDF
    </button>

</div>

        </div>


        <!-- TABS -->

        <div class="mb-6">

            <div class="
                bg-white
                rounded-2xl
                shadow-lg
                p-2
                inline-flex
                gap-2
            ">

                <button
                    id="tab-lt"
                    onclick="changeTab('LT')"
                    class="
                        tab-button
                        bg-blue-600
                        text-white
                        px-8
                        py-3
                        rounded-xl
                        font-semibold
                        transition
                    "
                >
                    LT
                </button>

                <button
                    id="tab-total"
                    onclick="changeTab('TOTAL')"
                    class="
                        tab-button
                        text-gray-600
                        px-8
                        py-3
                        rounded-xl
                        font-semibold
                        transition
                    "
                >
                    Total
                </button>

            </div>

        </div>

        <!-- ================================= -->
        <!-- LT SECTION -->
        <!-- ================================= -->

        <div
            id="section-lt"
            class="
                bg-white
                rounded-3xl
                shadow-xl
                overflow-hidden
            "
        >

            <div class="
                p-8
                border-b
                border-gray-100
                bg-gradient-to-r
                from-blue-50
                to-white
            ">

                <h2 class="text-3xl font-black text-gray-800">
                    Listado de Empaque
                </h2>

                <p class="text-gray-500 mt-2">
                    Información logística detallada
                </p>

            </div>

            <div class="p-8">

                <!-- INFO GRID -->

                <div class="grid grid-cols-1 xl:grid-cols-2 gap-8 mb-8">

                    <div class="
                        border
                        border-gray-200
                        rounded-3xl
                        p-6
                        bg-gray-50
                    ">

                        <div class="flex items-center justify-between mb-6">

                            <h3 class="text-xl font-bold text-gray-800">
                                Información Receptor
                            </h3>

                            <span class="
                                bg-blue-100
                                text-blue-700
                                px-4
                                py-1
                                rounded-full
                                text-sm
                                font-semibold
                            ">
                                Receptor
                            </span>

                        </div>

                        <div class="space-y-5">

                            ${buildInfo('Vía de Embarque', receptor.via)}
                            ${buildInfo('Cliente', receptor.cliente)}
                            ${buildInfo('ID Fiscal', receptor.idFiscal)}
                            ${buildInfo('Domicilio', receptor.domicilio)}
                        </div>

                    </div>

                    <div class="
                        border
                        border-gray-200
                        rounded-3xl
                        p-6
                        bg-gray-50
                    ">

                        <div class="flex items-center justify-between mb-6">

                            <h3 class="text-xl font-bold text-gray-800">
                                Información Destinatario
                            </h3>

                            <span class="
                                bg-green-100
                                text-green-700
                                px-4
                                py-1
                                rounded-full
                                text-sm
                                font-semibold
                            ">
                                Destino
                            </span>

                        </div>

                        <div class="space-y-5">


                        ${buildInfo('Nombre', destinatario.nombre)}
                        ${buildInfo('ID Fiscal', destinatario.idFiscal)}
                        ${buildInfo('Domicilio', destinatario.domicilio)}
                        ${buildInfo('Pedido', destinatario.pedido)}

                        </div>

                    </div>

                </div>

                <!-- SUMMARY -->

          <div class="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">

    ${buildMiniCard(
            'Cajas',
            grandTotals.cajas.toLocaleString('en-US')
        )}

    ${buildMiniCard(
            'Productos',
            grandTotals.piezas.toLocaleString('en-US')
        )}

    ${buildMiniCard(
            'Peso Total',
            grandTotals.pesoBruto.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }) + ' KG'
        )}

    ${buildMiniCard(
            'Pallets',
            grandTotals.pallets.toLocaleString('en-US')
        )}

</div>

                <!-- TABLE -->

                <div class="
                    border
                    border-gray-200
                    rounded-3xl
                    overflow-hidden
                ">

                    <div class="
                        p-6
                        border-b
                        border-gray-200
                        flex
                        justify-between
                        items-center
                    ">

                        <div>

                            <h3 class="text-xl font-bold text-gray-800">
                                Detalle de Productos
                            </h3>

                            <p class="text-gray-500 text-sm mt-1">
                                Productos incluidos en el embarque
                            </p>

                        </div>

                    </div>

                    <div class="overflow-auto custom-scroll">

                        <table class="w-full min-w-[1200px]">

                            <thead class="table-header">

                                <tr>

                                    <th class="text-left p-5 font-bold">
                                        Caja
                                    </th>

                                    <th class="text-left p-5 font-bold">
                                        Código
                                    </th>

                                    <th class="text-left p-5 font-bold">
                                        Descripción
                                    </th>

                                    <th class="text-center p-5 font-bold">
                                        Cantidad
                                    </th>

                                    <th class="text-center p-5 font-bold">
                                        Peso
                                    </th>

                                    <th class="text-center p-5 font-bold">
                                        Pallet
                                    </th>

                                </tr>

                            </thead>
                                <tbody>

                                    ${Object.keys(groupedLines).map((tranId) => {

            return `

                                            <!-- HEADER PEDIDO -->

                                            <tr class="bg-gray-200">

                                                <td
                                                    colspan="6"
                                                    class="
                                                        p-5
                                                        font-black
                                                        text-gray-800
                                                        text-lg
                                                    "
                                                >
                                                    Pedido: ${tranId}
                                                </td>

                                            </tr>

                                            ${groupedLines[tranId]
                    .map(buildLTLine)
                    .join('')}

                                        `;

        }).join('')}

                                </tbody>
                         </table>

                    </div>

                </div>

            </div>

        </div>

        <!-- ================================= -->
        <!-- TOTAL SECTION -->
        <!-- ================================= -->

        <div
            id="section-total"
            class="
                hidden
                bg-white
                rounded-3xl
                shadow-xl
                overflow-hidden
            "
        >

            <div class="
                p-8
                border-b
                border-gray-100
                bg-gradient-to-r
                from-green-50
                to-white
            ">

                <div class="flex items-center justify-between">

                    <div>

                        <h2 class="text-3xl font-black text-gray-800">
                            Totales Consolidados
                        </h2>

                        <p class="text-gray-500 mt-2">
                            Resumen general financiero y logístico
                        </p>

                    </div>

                    <div class="
                        bg-green-100
                        text-green-700
                        px-5
                        py-2
                        rounded-full
                        font-semibold
                    ">
                        Total General
                    </div>

                </div>

            </div>

            <div class="p-8">

                <div class="
                    border
                    border-gray-200
                    rounded-3xl
                    overflow-hidden
                ">

                    <div class="overflow-auto custom-scroll">

                        <table class="w-full min-w-[1500px]">

                            <thead class="table-header">

                                <tr>

                                    <th class="text-left p-5 font-bold">
                                        Pedido
                                    </th>

                                    <th class="text-left p-5 font-bold">
                                        Descripción
                                    </th>

                                    <th class="text-left p-5 font-bold">
                                        Factura
                                    </th>

                                    <th class="text-right p-5 font-bold">
                                        Peso Neto
                                    </th>

                                    <th class="text-right p-5 font-bold">
                                        Peso Bruto
                                    </th>

                                    <th class="text-center p-5 font-bold">
                                        Cajas
                                    </th>

                                    <th class="text-center p-5 font-bold">
                                        Pallets
                                    </th>

                                    <th class="text-right p-5 font-bold">
                                        Pieza
                                    </th>

                                    <th class="text-right p-5 font-bold">
                                        Valor
                                    </th>

                                </tr>

                            </thead>

          <tbody>

    ${totalLines.map(buildTotalLine).join('')}

    <tr>

        <td
            colspan="3"
            class="
                p-5
                font-black
                text-gray-800
                text-right
            "
        >
            TOTAL
        </td>

        <td class="p-5 text-right font-black text-gray-800">
            ${grandTotals.pesoNeto.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}
        </td>

        <td class="p-5 text-right font-black text-gray-800">
            ${grandTotals.pesoBruto.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}
        </td>

        <td class="p-5 text-center font-black text-gray-800">
            ${grandTotals.cajas.toLocaleString('en-US')}
        </td>

        <td class="p-5 text-center font-black text-gray-800">
            ${grandTotals.pallets.toLocaleString('en-US')}
        </td>

        <td class="p-5 text-right font-black text-gray-800">
            ${grandTotals.piezas.toLocaleString('en-US')}
        </td>

        <td class="p-5 text-right font-black text-green-700">
            $${grandTotals.valor.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}
        </td>

    </tr>

</tbody>

                        </table>

                    </div>

                </div>

            </div>

        </div>

    </div>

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

<script>

const GROUPED_LINES =
    JSON.parse(
        decodeURIComponent('${GROUPED_SAFE}')
    );

const TOTAL_LINES =
    JSON.parse(
        decodeURIComponent('${TOTAL_SAFE}')
    );

const COUNTRY_DATA_JS =
    JSON.parse(
        decodeURIComponent(
            '${encodeURIComponent(JSON.stringify(countryData))}'
        )
    );

function goBack(){

    Swal.close();

    history.back();
}

    function generateReport(){

        Swal.fire({
            title:'Generando reporte...',
            text:'Por favor espere',
            allowOutsideClick:false,
            didOpen: () => {
                Swal.showLoading();
            }
        });

        setTimeout(() => {

            Swal.fire({
                icon:'success',
                title:'Reporte generado correctamente'
            });

        }, 1800);
    }

    function changeTab(tab){

        const ltSection = document.getElementById('section-lt');
        const totalSection = document.getElementById('section-total');

        const ltButton = document.getElementById('tab-lt');
        const totalButton = document.getElementById('tab-total');

        [ltButton, totalButton].forEach(btn => {

            btn.classList.remove(
                'bg-blue-600',
                'text-white'
            );

            btn.classList.add(
                'text-gray-600'
            );
        });

        if(tab === 'LT'){

            ltSection.classList.remove('hidden');
            totalSection.classList.add('hidden');

            ltButton.classList.add(
                'bg-blue-600',
                'text-white'
            );

        }else{

            totalSection.classList.remove('hidden');
            ltSection.classList.add('hidden');

            totalButton.classList.add(
                'bg-blue-600',
                'text-white'
            );
        }
    }

// ========================================
// EXCEL
// ========================================

function generateExcel(){

const receptor = COUNTRY_DATA_JS.receptor;
const destinatario = COUNTRY_DATA_JS.destinatario;

    Swal.fire({
        title:'Generando Excel...',
        allowOutsideClick:false,
        showConfirmButton:false,
        didOpen:() => {
            Swal.showLoading();
        }
    });

    try{

        const wb = XLSX.utils.book_new();

        // ====================================
        // SHEET LT
        // ====================================

        const ltData = [];

        // ====================================
        // TITULO
        // ====================================

        ltData.push([
            'REPORTE LOGÍSTICO ${countryName}'
        ]);

        ltData.push([]);

        // ====================================
        // RECEPTOR
        // ====================================

        ltData.push([
            'INFORMACIÓN RECEPTOR'
        ]);

        ltData.push([
            'Vía de Embarque',
            receptor.via
        ]);

        ltData.push([
            'Cliente',
            receptor.cliente
        ]);

        ltData.push([
            'ID Fiscal',
            receptor.idFiscal
        ]);

        ltData.push([
            'Domicilio',
            receptor.domicilio
        ]);

        ltData.push([]);

        // ====================================
        // DESTINATARIO
        // ====================================

        ltData.push([
            'INFORMACIÓN DESTINATARIO'
        ]);

        ltData.push([
            'Nombre',
            destinatario.nombre
        ]);

        ltData.push([
            'ID Fiscal',
            destinatario.idFiscal
        ]);

        ltData.push([
            'Domicilio',
            destinatario.domicilio
        ]);

        ltData.push([
            'Pedido',
            destinatario.pedido
        ]);

        ltData.push([]);

        // ====================================
        // RESUMEN
        // ====================================

        ltData.push([
            'RESUMEN'
        ]);

        ltData.push([
            'Cajas',
            '1,308'
        ]);

        ltData.push([
            'Productos',
            '228,887'
        ]);

        ltData.push([
            'Peso Total',
            '12,307.97 KG'
        ]);

        ltData.push([
            'Pallets',
            '28'
        ]);

        ltData.push([]);
        ltData.push([]);

        // ====================================
        // HEADERS TABLA
        // ====================================

        ltData.push([
            'Caja',
            'Código',
            'Descripción',
            'Cantidad',
            'Peso',
            'Pallet'
        ]);

        // ====================================
        // DETALLE LT
        // ====================================

        
    Object.values(GROUPED_LINES).flat().forEach(line => {
        ltData.push([
            line.caja,
            line.codigo,
            line.descripcion,
            line.cantidad,
            line.peso,
            line.pallet
        ]);
    });

        const wsLT =
            XLSX.utils.aoa_to_sheet(ltData);

        // ====================================
        // ANCHOS
        // ====================================

        wsLT['!cols'] = [
            { wch: 25 },
            { wch: 30 },
            { wch: 70 },
            { wch: 15 },
            { wch: 15 },
            { wch: 12 }
        ];

        // ====================================
        // ESTILOS TITULOS
        // ====================================

        const titleCells = [
            'A1',
            'A3',
            'A9',
            'A15',
            'A22'
        ];

        titleCells.forEach(cell => {

            if(wsLT[cell]){

                wsLT[cell].s = {

                    font:{
                        bold:true,
                        sz:14,
                        color:{ rgb:'FFFFFF' }
                    },

                    fill:{
                        fgColor:{ rgb:'0F2D6B' }
                    },

                    alignment:{
                        horizontal:'center',
                        vertical:'center'
                    }
                };
            }
        });

        // ====================================
        // ESTILO HEADERS TABLA
        // ====================================

        const tableHeaderRow = 22;

        for(let c = 0; c <= 5; c++){

            const cell =
                XLSX.utils.encode_cell({
                    r: tableHeaderRow,
                    c
                });

            if(wsLT[cell]){

                wsLT[cell].s = {

                    font:{
                        bold:true,
                        color:{ rgb:'FFFFFF' }
                    },

                    fill:{
                        fgColor:{ rgb:'1E3A8A' }
                    },

                    alignment:{
                        horizontal:'center',
                        vertical:'center',
                        wrapText:true
                    }
                };
            }
        }

        XLSX.utils.book_append_sheet(
            wb,
            wsLT,
            'LT'
        );

        // ====================================
        // SHEET TOTAL
        // ====================================

        const totalData = [];

        totalData.push([
            'TOTALES CONSOLIDADOS'
        ]);

        totalData.push([]);

        totalData.push([
            'Pedido',
            'Descripción',
            'Factura',
            'Peso Neto',
            'Peso Bruto',
            'Cajas',
            'Pallets',
            'Piezas',
            'Valor'
        ]);

        // ====================================
        // DETALLE TOTAL
        // ====================================
const totalLinesData = ${JSON.stringify(totalLines)};

totalLinesData.forEach(line => {

    totalData.push([
        line.pedido,
        line.descripcion,
        line.factura,
        line.pesoNeto,
        line.pesoBruto,
        line.cajas,
        line.pallets,
        line.piezas,
        line.valor
    ]);
});

        // ====================================
        // TOTAL GENERAL
        // ====================================

        totalData.push([
            '',
            '',
            'TOTAL',
            '11,775.97',
            '12,307.97',
            '1,308',
            '28',
            '228,887',
            '$160,094.23'
        ]);

        const wsTotal =
            XLSX.utils.aoa_to_sheet(totalData);

        wsTotal['!cols'] = [
            { wch: 16 },
            { wch: 40 },
            { wch: 38 },
            { wch: 18 },
            { wch: 18 },
            { wch: 12 },
            { wch: 12 },
            { wch: 16 },
            { wch: 18 }
        ];

        // ====================================
        // TITULO TOTAL
        // ====================================

        if(wsTotal['A1']){

            wsTotal['A1'].s = {

                font:{
                    bold:true,
                    sz:14,
                    color:{ rgb:'FFFFFF' }
                },

                fill:{
                    fgColor:{ rgb:'166534' }
                }
            };
        }

        // ====================================
        // HEADER TOTAL
        // ====================================

        for(let c = 0; c <= 8; c++){

            const cell =
                XLSX.utils.encode_cell({
                    r: 2,
                    c
                });

            if(wsTotal[cell]){

                wsTotal[cell].s = {

                    font:{
                        bold:true,
                        color:{ rgb:'FFFFFF' }
                    },

                    fill:{
                        fgColor:{ rgb:'166534' }
                    },

                    alignment:{
                        horizontal:'center',
                        vertical:'center',
                        wrapText:true
                    }
                };
            }
        }

        XLSX.utils.book_append_sheet(
            wb,
            wsTotal,
            'TOTAL'
        );

        // ====================================
        // EXPORTAR
        // ====================================

        XLSX.writeFile(
            wb,
            'Reporte_Logistico.xlsx'
        );

        Swal.close();

        setTimeout(() => {

            Swal.fire({
                icon:'success',
                title:'Excel generado',
                timer:1200,
                showConfirmButton:false
            });

        },150);

    }catch(e){

        console.error(e);

        Swal.fire({
            icon:'error',
            title:'Error al generar Excel'
        });
    }
}

// ========================================
// PDF
// ========================================

async function generatePDF(){

const receptor = COUNTRY_DATA_JS.receptor;
const destinatario = COUNTRY_DATA_JS.destinatario;

    Swal.fire({
        title:'Generando PDF...',
        allowOutsideClick:false,
        showConfirmButton:false,
        didOpen:() => {
            Swal.showLoading();
        }
    });

    try{

        const { jsPDF } = window.jspdf;

        const doc = new jsPDF({
            orientation:'landscape',
            unit:'mm',
            format:'a4'
        });

        // ====================================
        // HEADER
        // ====================================

        doc.setFontSize(24);
        doc.setTextColor(15,45,107);

        doc.text(
            'Reporte Logístico',
            14,
            18
        );

        doc.setFontSize(12);
        doc.setTextColor(100);

        doc.text(
            'País: ${countryName}',
            14,
            28
        );

        // ====================================
        // RECEPTOR
        // ====================================

        doc.setFontSize(14);
        doc.setTextColor(15,45,107);

        doc.text(
            'Información Receptor',
            14,
            42
        );

        doc.setFontSize(10);
        doc.setTextColor(60);

        doc.text(
            'Cliente: ' + receptor.cliente,
            14,
            50
        );

        doc.text(
            'ID Fiscal: ' + receptor.idFiscal,
            14,
            56
        );

        doc.text(
            'Domicilio: ' + receptor.domicilio,
            14,
            62
        );

        // ====================================
        // DESTINO
        // ====================================

        doc.setFontSize(14);
        doc.setTextColor(15,45,107);

        doc.text(
            'Información Destinatario',
            150,
            42
        );

        doc.setFontSize(10);
        doc.setTextColor(60);

        doc.text(
            'Nombre: ' + destinatario.nombre,
            150,
            50
        );

        doc.text(
            'ID Fiscal: ' + destinatario.idFiscal,
            150,
            56
        );

        doc.text(
            'Pedido: ' + destinatario.pedido,
            150,
            62
        );

        // ====================================
        // TABLA LT
        // ====================================

        doc.autoTable({

            startY: 75,

            head:[[
                'Caja',
                'Código',
                'Descripción',
                'Cantidad',
                'Peso',
                'Pallet'
            ]],


        body:
            Object.values(GROUPED_LINES).flat().map(line => [
                line.caja,
                line.codigo,
                line.descripcion,
                line.cantidad,
                line.peso,
                line.pallet
            ]),
            theme:'grid',

            headStyles:{
                fillColor:[15,45,107]
            },

            styles:{
                fontSize:8
            }
        });

        // ====================================
        // NUEVA PAGINA
        // ====================================

        doc.addPage();

        doc.setFontSize(22);
        doc.setTextColor(15,45,107);

        doc.text(
            'Totales Consolidados',
            14,
            18
        );

        // ====================================
        // TABLA TOTAL
        // ====================================
const totalLinesData = ${JSON.stringify(totalLines)};

doc.autoTable({

    startY: 30,

    head: [[
        'Pedido',
        'Descripción',
        'Factura',
        'Peso Neto',
        'Peso Bruto',
        'Cajas',
        'Pallets',
        'Piezas',
        'Valor'
    ]],

    body: totalLinesData.map(line => [
        line.pedido,
        line.descripcion,
        line.factura,
        line.pesoNeto,
        line.pesoBruto,
        line.cajas,
        line.pallets,
        line.piezas,
        line.valor
    ]),

    theme: 'grid',

    headStyles: {
        fillColor: [22,101,52]
    },

    styles: {
        fontSize: 8
    }
});

        // ====================================
        // SAVE
        // ====================================

        doc.save(
            'Reporte_Logistico.pdf'
        );

        Swal.close();

        setTimeout(() => {

            Swal.fire({
                icon:'success',
                title:'PDF generado',
                timer:1200,
                showConfirmButton:false
            });

        },150);

    }catch(e){

        console.error(e);

        Swal.fire({
            icon:'error',
            title:'Error al generar PDF'
        });
    }
}
</script>

</body>
</html>
        `;

        context.response.write(html);
    };

    // =========================================
    // COMPONENTS
    // =========================================

    const buildInput = (label, type) => {

        return `
            <div>

                <label class="text-sm text-gray-500 block mb-2">
                    ${label}
                </label>

                <input
                    type="${type}"
                    class="
                        w-full
                        border
                        border-gray-300
                        rounded-2xl
                        p-4
                        focus:ring-2
                        focus:ring-blue-500
                        outline-none
                    "
                />

            </div>
        `;
    };

    const buildSelect = (label) => {

        return `
            <div>

                <label class="text-sm text-gray-500 block mb-2">
                    ${label}
                </label>

                <select
                    class="
                        w-full
                        border
                        border-gray-300
                        rounded-2xl
                        p-4
                        focus:ring-2
                        focus:ring-blue-500
                        outline-none
                    "
                >
                    <option>Todos</option>
                </select>

            </div>
        `;
    };

    const buildInfo = (label, value) => {

        return `
            <div>

                <p class="text-sm text-gray-500 mb-1">
                    ${label}
                </p>

                <p class="
                    font-semibold
                    text-gray-800
                    leading-relaxed
                ">
                    ${value}
                </p>

            </div>
        `;
    };

    const buildMiniCard = (title, value) => {

        return `
            <div class="
                bg-white
                border
                border-gray-200
                rounded-2xl
                p-5
                shadow-sm
            ">

                <p class="text-sm text-gray-500">
                    ${title}
                </p>

                <h4 class="
                    text-2xl
                    font-black
                    text-gray-800
                    mt-2
                ">
                    ${value}
                </h4>

            </div>
        `;
    };

    const buildKPI = (title, value, icon) => {

        return `
            <div class="
                bg-white
                rounded-3xl
                shadow-lg
                p-6
                flex
                items-center
                justify-between
            ">

                <div>

                    <p class="text-gray-500 text-sm">
                        ${title}
                    </p>

                    <h3 class="
                        text-3xl
                        font-black
                        text-gray-800
                        mt-2
                    ">
                        ${value}
                    </h3>

                </div>

                <div class="
                    text-4xl
                    bg-blue-100
                    w-16
                    h-16
                    rounded-2xl
                    flex
                    items-center
                    justify-center
                ">
                    ${icon}
                </div>

            </div>
        `;
    };

    const buildLTLine = (line) => {

        return `
        <tr class="
            border-b
            border-gray-100
            hover:bg-blue-50
            transition
        ">

            <td class="p-5 font-semibold text-gray-700">
                ${line.caja}
            </td>

            <td class="p-5 text-gray-700 font-medium">
                ${line.codigo}
            </td>

            <td class="p-5 text-gray-600">
                ${line.descripcion}
            </td>

            <td class="p-5 text-center text-gray-700 font-semibold">
                ${line.cantidad}
            </td>

            <td class="p-5 text-center text-gray-700">
                ${line.peso}
            </td>

            <td class="p-5 text-center">

                <span class="
                    bg-gray-100
                    text-gray-700
                    px-4
                    py-2
                    rounded-full
                    text-sm
                    font-semibold
                ">
                    ${line.pallet}
                </span>

            </td>

        </tr>
    `;
    };

    const buildTotalLine = (line) => {

        return `
            <tr class="
                border-b
                border-gray-100
                hover:bg-gray-50
                transition
            ">

                <td class="p-5 font-semibold text-gray-800">
                    ${line.pedido}
                </td>

                <td class="p-5 text-gray-700 font-medium">
                    ${line.descripcion}
                </td>

                <td class="p-5 text-blue-700 font-semibold">
                    ${line.factura}
                </td>

                <td class="p-5 text-right text-gray-700">
                    ${line.pesoNeto}
                </td>

                <td class="p-5 text-right text-gray-700">
                    ${line.pesoBruto}
                </td>

                <td class="p-5 text-center text-gray-700">
                    ${line.cajas}
                </td>

                <td class="p-5 text-center text-gray-700">
                    ${line.pallets}
                </td>

                <td class="p-5 text-right text-gray-700">
                    ${line.piezas}
                </td>

                <td class="p-5 text-right font-bold text-green-700">
                    ${line.valor}
                </td>

            </tr>
        `;
    };

    return { onRequest };

});