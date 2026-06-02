/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 * @NModuleScope SameAccount
 */
define(['N/currentRecord', 'N/url', './sweetalert2.all.min.js'], function(currentRecord, url, Swal) {
    var OPCIONES_ETIQUETA = [
        { etiqueta: 'Etiqueta de Identificación Materiales', area: 'Recepción Componentes' },
        { etiqueta: 'ZMT_IMPRESION_ETIQUETA_MISCELANEOS', area: 'Recepción Componentes' }
    ];

    function openItemReceiptLabelModal() {
        try {
            if (typeof Swal === 'undefined' || !Swal.fire) {
                showError('No se encontró la librería SweetAlert (Swal).');
                return;
            }

            var htmlSelect = [
                '<label for="zmtSwalEtiquetaIR" style="display:block;text-align:left;font-weight:600;margin-bottom:6px;">Tipo de etiqueta</label>',
                '<select id="zmtSwalEtiquetaIR" class="swal2-select" style="display:block;width:100%;margin:0;">',
                '<option value="">-- Seleccione una opción --</option>',
                buildOptionsHtml(),
                '</select>'
            ].join('');

            Swal.fire({
                title: 'Imprimir etiqueta',
                icon: 'info',
                html: htmlSelect,
                showCancelButton: true,
                confirmButtonText: 'Imprimir',
                cancelButtonText: 'Cancelar',
                focusConfirm: false,
                preConfirm: function() {
                    var select = document.getElementById('zmtSwalEtiquetaIR');
                    if (!select || !select.value) {
                        Swal.showValidationMessage('Selecciona un tipo de etiqueta.');
                        return false;
                    }
                    return select.value;
                }
            }).then(function(result) {
                if (result.isConfirmed && result.value) {
                    printSelectedLabel(result.value);
                }
            });
        } catch (e) {
            showError('Error al abrir modal: ' + e.message);
        }
    }

    function printSelectedLabel(etiquetaSeleccionada) {
        try {
            var rec = currentRecord.get();
            var config = getSuiteletConfig(rec);
            if (!config.scriptId || !config.deploymentId) {
                showError('No se encontró la configuración del Suitelet de impresión.');
                return;
            }

            var opcion = OPCIONES_ETIQUETA.filter(function(item) {
                return item.etiqueta === etiquetaSeleccionada;
            })[0];
            if (!opcion) {
                showError('No se encontró configuración para la etiqueta seleccionada.');
                return;
            }

            var suiteletUrl = url.resolveScript({
                scriptId: config.scriptId,
                deploymentId: config.deploymentId
            });

            var datos = buildDatosParaEtiqueta(rec, opcion.etiqueta);
            submitPostToNewTab(suiteletUrl, {
                action: 'generarEtiqueta',
                areaNombre: opcion.area,
                etiquetaNombre: opcion.etiqueta,
                datos: JSON.stringify(datos)
            });
            showSuccess('Se abrió la impresión en una nueva pestaña.');
        } catch (e) {
            showError('Error al generar etiqueta: ' + e.message);
        }
    }

    /** Recepciones cuyas etiquetas cargan líneas vía SuiteQL en el Suitelet (mismo criterio que el módulo). */
    function buildDatosParaEtiqueta(rec, etiquetaNombre) {
        if (etiquetaNombre === 'Etiqueta de Identificación Materiales' || etiquetaNombre === 'ZMT_IMPRESION_ETIQUETA_MISCELANEOS') {
            return {
                internalId: rec.id,
                id: rec.id
            };
        }
        return buildDatos(rec);
    }

    function buildDatos(rec) {
        return {
            internalId: rec.id,
            id: rec.id,
            tranid: rec.getValue({ fieldId: 'tranid' }) || '',
            trandate: rec.getValue({ fieldId: 'trandate' }) || '',
            entity: rec.getValue({ fieldId: 'entity' }) || '',
            createdfrom: rec.getValue({ fieldId: 'createdfrom' }) || '',
            location: rec.getValue({ fieldId: 'location' }) || '',
            memo: rec.getValue({ fieldId: 'memo' }) || ''
        };
    }

    function getSuiteletConfig(rec) {
        return {
            scriptId: rec.getValue({ fieldId: 'custpage_zmt_ir_sl_scriptid' }) || 'customscript_sl_print_etiquetas',
            deploymentId: rec.getValue({ fieldId: 'custpage_zmt_ir_sl_deployid' }) || 'customdeploy_sl_print_etiquetas'
        };
    }

    function buildOptionsHtml() {
        return OPCIONES_ETIQUETA.map(function(opcion) {
            return '<option value="' + escapeHtml(opcion.etiqueta) + '">' + escapeHtml(opcion.etiqueta) + '</option>';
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
        openItemReceiptLabelModal: openItemReceiptLabelModal
    };
});
