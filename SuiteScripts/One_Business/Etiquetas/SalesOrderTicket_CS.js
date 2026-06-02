/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 * @NModuleScope SameAccount
 */
define(['N/currentRecord', 'N/url', './sweetalert2.all.min.js'], function(currentRecord, url, Swal) {
    var OPCIONES_TICKET = [
        { label: 'Corte de Caja', etiqueta: 'Ticket caja', area: 'Distribución' },
        { label: 'Corte Parcial', etiqueta: 'Ticket parcial', area: 'Distribución' }
    ];

    function openSalesOrderTicketModal() {
        try {
            if (typeof Swal === 'undefined' || !Swal.fire) {
                showError('No se encontró la librería SweetAlert (Swal).');
                return;
            }

            var htmlSelect = [
                '<label for="zmtSwalTipoTicket" style="display:block;text-align:left;font-weight:600;margin-bottom:6px;">Tipo de impresión</label>',
                '<select id="zmtSwalTipoTicket" class="swal2-select" style="display:block;width:100%;margin:0;">',
                '<option value="">-- Seleccione una opción --</option>',
                buildOptionsHtml(),
                '</select>'
            ].join('');

            Swal.fire({
                title: 'Imprimir Ticket',
                icon: 'info',
                html: htmlSelect,
                showCancelButton: true,
                confirmButtonText: 'Imprimir',
                cancelButtonText: 'Cancelar',
                focusConfirm: false,
                preConfirm: function() {
                    var select = document.getElementById('zmtSwalTipoTicket');
                    if (!select || !select.value) {
                        Swal.showValidationMessage('Selecciona un tipo de impresión.');
                        return false;
                    }
                    return select.value;
                }
            }).then(function(result) {
                if (result.isConfirmed && result.value) {
                    printSelectedTicket(result.value);
                }
            });
        } catch (e) {
            showError('Error al abrir modal: ' + e.message);
        }
    }

    function printSelectedTicket(etiquetaSeleccionada) {
        try {
            if (!etiquetaSeleccionada) {
                showError('Selecciona un tipo de impresión.');
                return;
            }

            var rec = currentRecord.get();
            var config = getSuiteletConfig(rec);
            if (!config.scriptId || !config.deploymentId) {
                showError('No se encontró la configuración del Suitelet de impresión.');
                return;
            }

            var opcion = OPCIONES_TICKET.filter(function(item) {
                return item.etiqueta === etiquetaSeleccionada;
            })[0];
            if (!opcion) {
                showError('No se encontró configuración para el ticket seleccionado.');
                return;
            }

            var suiteletUrl = url.resolveScript({
                scriptId: config.scriptId,
                deploymentId: config.deploymentId
            });

            var datos = buildDatosTicket(rec, opcion.etiqueta);
            submitPostToNewTab(suiteletUrl, {
                action: 'generarEtiqueta',
                areaNombre: opcion.area,
                etiquetaNombre: opcion.etiqueta,
                datos: JSON.stringify(datos)
            });
            showSuccess('Se abrió la impresión en una nueva pestaña.');
        } catch (e) {
            showError('Error al generar ticket: ' + e.message);
        }
    }

    function buildDatosTicket(rec, etiquetaNombre) {
        var cliente = rec.getText({ fieldId: 'entity' }) || rec.getValue({ fieldId: 'entity' }) || '';
        var pedidoVentas = rec.getValue({ fieldId: 'tranid' }) || '';
        var ubicacion = rec.getText({ fieldId: 'location' }) || rec.getValue({ fieldId: 'location' }) || '';
        var fecha = formatFecha(rec.getValue({ fieldId: 'trandate' }));

        if (etiquetaNombre === 'Ticket caja') {
            return {
                internalId: rec.id,
                id: rec.id,
                pedidoVentas: pedidoVentas,
                cliente: cliente,
                caja: ubicacion
            };
        }

        return {
            internalId: rec.id,
            id: rec.id,
            pedidoVentas: pedidoVentas,
            fecha: fecha,
            cliente: cliente
        };
    }

    function formatFecha(trandate) {
        if (!trandate) {
            return '';
        }
        try {
            var dt = new Date(trandate);
            return isNaN(dt.getTime()) ? String(trandate) : dt.toLocaleDateString('es-MX');
        } catch (e) {
            return String(trandate);
        }
    }

    function getSuiteletConfig(rec) {
        return {
            scriptId: rec.getValue({ fieldId: 'custpage_zmt_so_ticket_sl_scriptid' }) || 'customscript_sl_print_etiquetas',
            deploymentId: rec.getValue({ fieldId: 'custpage_zmt_so_ticket_sl_deployid' }) || 'customdeploy_sl_print_etiquetas'
        };
    }

    function buildOptionsHtml() {
        return OPCIONES_TICKET.map(function(opcion) {
            return '<option value="' + escapeHtml(opcion.etiqueta) + '">' + escapeHtml(opcion.label) + '</option>';
        }).join('');
    }

    function escapeHtml(texto) {
        return String(texto || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function submitPostToNewTab(actionUrl, params) {
        var form = document.createElement('form');
        form.method = 'POST';
        form.action = actionUrl;
        form.target = '_blank';
        form.style.display = 'none';

        Object.keys(params).forEach(function(key) {
            var input = document.createElement('input');
            input.type = 'hidden';
            input.name = key;
            input.value = params[key];
            form.appendChild(input);
        });

        document.body.appendChild(form);
        form.submit();
        document.body.removeChild(form);
    }

    function showError(message) {
        if (typeof Swal !== 'undefined' && Swal.fire) {
            Swal.fire({
                icon: 'error',
                title: 'Atención',
                text: message
            });
        } else {
            alert(message);
        }
    }

    function showSuccess(message) {
        if (typeof Swal !== 'undefined' && Swal.fire) {
            Swal.fire({
                icon: 'success',
                title: 'Listo',
                text: message,
                timer: 1400,
                showConfirmButton: false
            });
        } else {
            alert(message);
        }
    }

    function pageInit() {}

    return {
        pageInit: pageInit,
        openSalesOrderTicketModal: openSalesOrderTicketModal
    };
});
