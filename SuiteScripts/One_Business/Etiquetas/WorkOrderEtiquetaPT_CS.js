/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 * @NModuleScope SameAccount
 */
define(['N/currentRecord', 'N/url', './sweetalert2.all.min.js'], function(currentRecord, url, Swal) {
    function printHojaIdentificacionPT() {
        try {
            var rec = currentRecord.get();
            var config = getSuiteletConfig(rec);
            if (!config.scriptId || !config.deploymentId) {
                showError('No se encontró la configuración del Suitelet de impresión.');
                return;
            }

            var ejecutar = function() {
                var suiteletUrl = url.resolveScript({
                    scriptId: config.scriptId,
                    deploymentId: config.deploymentId
                });

                var datos = buildDatos(rec);
                submitPostToNewTab(suiteletUrl, {
                    action: 'generarEtiqueta',
                    areaNombre: 'Producción',
                    etiquetaNombre: 'Hoja Identificación PT',
                    datos: JSON.stringify(datos)
                });
                showSuccess('Se abrió la impresión en una nueva pestaña.');
            };

            if (typeof Swal !== 'undefined' && Swal.fire) {
                Swal.fire({
                    title: 'Imprimir Hoja Identificación PT',
                    text: 'Se generará el PDF para esta Work Order.',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: 'Imprimir',
                    cancelButtonText: 'Cancelar'
                }).then(function(result) {
                    if (result.isConfirmed) {
                        ejecutar();
                    }
                });
            } else {
                ejecutar();
            }
        } catch (e) {
            showError('Error al generar etiqueta: ' + e.message);
        }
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
            scriptId: rec.getValue({ fieldId: 'custpage_zmt_wo_sl_scriptid' }) || 'customscript_sl_print_etiquetas',
            deploymentId: rec.getValue({ fieldId: 'custpage_zmt_wo_sl_deployid' }) || 'customdeploy_sl_print_etiquetas'
        };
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
        printHojaIdentificacionPT: printHojaIdentificacionPT
    };
});
