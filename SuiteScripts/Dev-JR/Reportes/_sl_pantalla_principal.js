/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */

define(['N/url', 'N/search'], (url, search) => {

    const onRequest = (context) => {

        const targetSuitelet = url.resolveScript({
            scriptId: 'customscript_sl_seleccionar_pedidos',
            deploymentId: 'customdeploy_sl_seleccionar_pedidos',
            returnExternalUrl: false
        });

        // Cargamos las órdenes de venta desde NetSuite
        const salesOrdersJson = getSalesOrdersJson();

        // Lista de países configurada con el código ISO de 2 letras (en minúsculas para la API de banderas)
        const countriesList = [
            { code: 'USA', iso: 'us', name: 'Estados Unidos' },
            { code: 'BO',  iso: 'bo', name: 'Bolivia' },
            { code: 'PA',  iso: 'pa', name: 'Panamá' },
            { code: 'NI',  iso: 'ni', name: 'Nicaragua' },
            { code: 'CR',  iso: 'cr', name: 'Costa Rica' },
            { code: 'SV',  iso: 'sv', name: 'El Salvador' },
            { code: 'GT',  iso: 'gt', name: 'Guatemala' },
            { code: 'HN',  iso: 'hn', name: 'Honduras' },
            { code: 'PR',  iso: 'pr', name: 'Puerto Rico' }
        ];

        const html = `
<!DOCTYPE html>
<html lang="es">

<head>
    <meta charset="UTF-8">
    <title>Generador de Reportes</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>

    <style>
        body {
            background: #f4f7fb;
            font-family: Inter, sans-serif;
        }
        .custom-scrollbar::-webkit-scrollbar {
            width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
            background: #f1f1f1;
            border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
            background: #cbd5e1;
            border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
            background: #94a3b8;
        }
    </style>
</head>

<body class="min-h-screen flex items-center justify-center p-6">

    <div class="bg-white shadow-2xl rounded-3xl p-10 w-full max-w-5xl">

        <div class="mb-8 border-b border-gray-100 pb-5 text-center">
            <h1 class="text-3xl font-bold text-gray-800">Generador de Reportes</h1>
            <p class="text-gray-400 text-sm mt-1">Completa los criterios para procesar la información</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">

            <div class="relative">
                <label class="block text-sm font-semibold text-gray-700 mb-2">País</label>
                <div class="relative">
                    <div id="selectedFlagContainer" class="hidden absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                        <img id="currentFlagImg" src="" alt="Bandera" class="w-6 h-4.5 object-cover rounded-sm shadow-sm" />
                    </div>
                    <input 
                        type="text"
                        id="countryInput" 
                        placeholder="Selecciona o busca un país..." 
                        class="w-full border border-gray-300 rounded-2xl py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white cursor-pointer transition-all pl-4"
                        autocomplete="off"
                        oninput="filterCountries()"
                        onfocus="showDropdown('countryDropdown')"
                    />
                    <div class="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-gray-400">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                </div>

                <div id="countryDropdown" class="hidden absolute z-50 w-full mt-2 bg-white border border-gray-200 rounded-2xl shadow-xl max-h-60 overflow-y-auto custom-scrollbar">
                    <div id="countryList" class="py-2"></div>
                </div>
            </div>

            <div class="relative">
                <label class="block text-sm font-semibold text-gray-700 mb-2">No. Pedido (Opcional)</label>
                <div class="relative">
                    <input 
                        type="text"
                        id="salesOrderInput" 
                        placeholder="Escribe para buscar... Ej. SO12345" 
                        class="w-full border border-gray-300 rounded-2xl px-4 py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        autocomplete="off"
                        oninput="filterOrders()"
                        onfocus="showDropdown('ordersDropdown')"
                    />
                    <div class="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-gray-400">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                </div>

                <div id="ordersDropdown" class="hidden absolute z-50 w-full mt-2 bg-white border border-gray-200 rounded-2xl shadow-xl max-h-60 overflow-y-auto custom-scrollbar">
                    <div id="dropdownList" class="py-2"></div>
                </div>
            </div>

            <div>
                <label class="block text-sm font-semibold text-gray-700 mb-2">Fecha Inicio</label>
                <input type="date" id="startDate" class="w-full border border-gray-300 rounded-2xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div>
                <label class="block text-sm font-semibold text-gray-700 mb-2">Fecha Fin</label>
                <input type="date" id="endDate" class="w-full border border-gray-300 rounded-2xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

        </div>

        <div class="mt-10 pt-6 border-t border-gray-100 flex justify-center">
            <button onclick="generateReport()" class="bg-blue-600 hover:bg-blue-700 text-white px-12 py-4 rounded-2xl font-semibold shadow-lg transition-all duration-300 transform hover:-translate-y-0.5 w-full sm:w-auto">
                Generar Reporte
            </button>
        </div>

    </div>

<script>
    const TARGET_SUITELET = '${targetSuitelet}';
    
    const ALL_COUNTRIES = ${JSON.stringify(countriesList)};
    const ALL_ORDERS = ${salesOrdersJson}; 

    let selectedCountryCode = null;

    document.addEventListener("DOMContentLoaded", () => {
        renderCountries(ALL_COUNTRIES);
        renderOrders(ALL_ORDERS);
        
        document.addEventListener("click", (e) => {
            if (!document.getElementById('countryInput').parentElement.parentElement.contains(e.target)) {
                hideDropdown('countryDropdown');
            }
            if (!document.getElementById('salesOrderInput').parentElement.parentElement.contains(e.target)) {
                hideDropdown('ordersDropdown');
            }
        });
    });

    function showDropdown(id) {
        document.getElementById(id).classList.remove("hidden");
    }

    function hideDropdown(id) {
        document.getElementById(id).classList.add("hidden");
    }

    // --- LÓGICA DE PAÍSES (CON FLAGCDN) ---
    function renderCountries(items) {
        const container = document.getElementById("countryList");
        container.innerHTML = "";

        if (items.length === 0) {
            container.innerHTML = \`<div class="px-4 py-3 text-sm text-gray-500 italic">No se encontraron países</div>\`;
            return;
        }

        items.forEach(item => {
            const flagUrl = \`https://flagcdn.com/w40/\${item.iso}.png\`;
            const div = document.createElement("div");
            div.className = "flex items-center gap-3 px-4 py-3 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0";
            div.innerHTML = \`
                <img src="\${flagUrl}" alt="\${item.name}" class="w-6 h-4.5 object-cover rounded shadow-xs border border-gray-100">
                <div class="text-sm font-medium text-gray-800">\${item.name} <span class="text-gray-400 text-xs">(\${item.code})</span></div>
            \`;
            div.onclick = () => {
                const input = document.getElementById("countryInput");
                const flagContainer = document.getElementById("selectedFlagContainer");
                const flagImg = document.getElementById("currentFlagImg");
                
                input.value = item.name;
                input.classList.remove('pl-4');
                input.classList.add('pl-14'); // Desplaza el texto para la imagen
                
                flagImg.src = \`https://flagcdn.com/w40/\${item.iso}.png\`;
                flagContainer.classList.remove('hidden');

                selectedCountryCode = item.code;
                hideDropdown('countryDropdown');
            };
            container.appendChild(div);
        });
    }

    function filterCountries() {
        const term = document.getElementById("countryInput").value.toLowerCase();
        
        if(!term) {
            selectedCountryCode = null;
            const input = document.getElementById("countryInput");
            input.classList.remove('pl-14');
            input.classList.add('pl-4');
            document.getElementById("selectedFlagContainer").classList.add('hidden');
        }

        const filtered = ALL_COUNTRIES.filter(c => 
            c.name.toLowerCase().includes(term) || 
            c.code.toLowerCase().includes(term)
        );
        renderCountries(filtered);
        showDropdown('countryDropdown');
    }

    // --- LÓGICA DE PEDIDOS ---
    function renderOrders(items) {
        const container = document.getElementById("dropdownList");
        container.innerHTML = "";

        if (items.length === 0) {
            container.innerHTML = \`<div class="px-4 py-3 text-sm text-gray-500 italic">No se encontraron resultados</div>\`;
            return;
        }

        items.forEach(item => {
            const div = document.createElement("div");
            div.className = "px-4 py-2.5 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0";
            div.innerHTML = \`
                <div class="text-sm font-semibold text-gray-800">\${item.tranid}</div>
                <div class="text-xs text-gray-500 mt-0.5">Cliente: \${item.customer}</div>
            \`;
            div.onclick = () => {
                document.getElementById("salesOrderInput").value = item.tranid;
                hideDropdown('ordersDropdown');
            };
            container.appendChild(div);
        });
    }

    function filterOrders() {
        const term = document.getElementById("salesOrderInput").value.toLowerCase();
        const filtered = ALL_ORDERS.filter(o => 
            o.tranid.toLowerCase().includes(term) || 
            o.customer.toLowerCase().includes(term)
        );
        renderOrders(filtered);
        showDropdown('ordersDropdown');
    }

    // --- PROCESAR REPORTE ---
    function generateReport() {
        const startDate = document.getElementById('startDate').value;
        const endDate = document.getElementById('endDate').value;
        const salesOrder = document.getElementById('salesOrderInput').value;

        if (!selectedCountryCode) {
            Swal.fire({ icon: 'warning', title: 'Selecciona un país de la lista' });
            return;
        }
        if (!startDate) {
            Swal.fire({ icon: 'warning', title: 'Selecciona fecha inicio' });
            return;
        }
        if (!endDate) {
            Swal.fire({ icon: 'warning', title: 'Selecciona fecha fin' });
            return;
        }
        if (startDate > endDate) {
            Swal.fire({ icon: 'error', title: 'La fecha inicio no puede ser mayor a la fecha fin' });
            return;
        }

        Swal.fire({
            title: 'Generando reporte...',
            text: 'Por favor espere',
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        setTimeout(() => {
            let finalUrl = TARGET_SUITELET +
                '&country=' + encodeURIComponent(selectedCountryCode) +
                '&startDate=' + encodeURIComponent(startDate) +
                '&endDate=' + encodeURIComponent(endDate);

            if (salesOrder) {
                finalUrl += '&salesOrder=' + encodeURIComponent(salesOrder);
            }

            window.location.href = finalUrl;
        }, 800);
    }
</script>

</body>
</html>
        `;

        context.response.write(html);
    };

    const getSalesOrdersJson = () => {
        let ordersArray = [];
        try {
            const salesOrderSearch = search.create({
                type: search.Type.SALES_ORDER,
                filters: [
                    ['mainline', 'is', 'T'],
                    'AND',
                    ['status', 'noneof', 'SalesOrd:C', 'SalesOrd:H']
                ],
                columns: [
                    search.createColumn({ name: 'tranid', sort: search.Sort.DESC }),
                    search.createColumn({ name: 'entity' })
                ]
            });

            const searchPagedData = salesOrderSearch.runPaged({ pageSize: 1000 });
            
            if (searchPagedData.pageRanges.length > 0) {
                const searchPage = searchPagedData.fetch({ index: 0 });
                searchPage.data.forEach((result) => {
                    ordersArray.push({
                        tranid: result.getValue({ name: 'tranid' }) || '',
                        customer: result.getText({ name: 'entity' }) || 'Venta Público / Desconocido'
                    });
                });
            }
        } catch (e) {
            ordersArray = [{ tranid: 'Error', customer: 'No se pudieron cargar pedidos' }];
        }
        return JSON.stringify(ordersArray);
    };

    return { onRequest };

});