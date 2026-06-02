/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 * @NModuleScope SameAccount
 */
define(['N/currentRecord', 'N/log'], function(currentRecord, log) {
    
    /**
     * Función que se ejecuta cuando cambia el campo Área
     */
    function fieldChanged(context) {
        try {
            if (!context || !context.currentRecord || !context.fieldId) {
                log.error('fieldChanged', 'Contexto inválido');
                return;
            }
            
            var currentRec = context.currentRecord;
            var fieldId = context.fieldId;
            
            if (fieldId === 'custpage_area') {
                try {
                    var areaSeleccionada = currentRec.getValue({
                        fieldId: 'custpage_area'
                    });
                    
                    var etiquetaField = currentRec.getField({
                        fieldId: 'custpage_etiqueta'
                    });
                    
                    if (!etiquetaField) {
                        log.error('fieldChanged', 'No se pudo obtener el campo etiqueta');
                        return;
                    }
                    
                    // Limpiar el campo de etiqueta
                    etiquetaField.removeAllOptions();
                    etiquetaField.addOption({
                        value: '',
                        text: '-- Seleccione una Etiqueta --'
                    });
                    
                    // Limpiar descripción
                    try {
                        currentRec.setValue({
                            fieldId: 'custpage_descripcion',
                            value: '--'
                        });
                    } catch (e) {
                        log.error('fieldChanged - Limpiar descripción', 'Error: ' + e.toString());
                    }
                    
                    // Si hay un área seleccionada, cargar las etiquetas correspondientes
                    if (areaSeleccionada && window.ETIQUETAS_DATA) {
                        try {
                            var etiquetas = window.ETIQUETAS_DATA.filter(function(item) {
                                return item && item.categoria === areaSeleccionada;
                            });
                            
                            etiquetas.forEach(function(item) {
                                try {
                                    if (item && item.etiqueta) {
                                        etiquetaField.addOption({
                                            value: item.etiqueta,
                                            text: item.etiqueta
                                        });
                                    }
                                } catch (e) {
                                    log.error('fieldChanged - addOption', 'Error al agregar opción: ' + e.toString());
                                }
                            });
                        } catch (e) {
                            log.error('fieldChanged - Filtrar etiquetas', 'Error: ' + e.toString());
                        }
                    }
                } catch (e) {
                    log.error('fieldChanged - Área', 'Error al procesar cambio de Área: ' + e.toString());
                }
            } else if (fieldId === 'custpage_etiqueta') {
                try {
                    var areaSeleccionada = currentRec.getValue({
                        fieldId: 'custpage_area'
                    });
                    
                    var etiquetaSeleccionada = currentRec.getValue({
                        fieldId: 'custpage_etiqueta'
                    });
                    
                    // Buscar la descripción correspondiente
                    if (areaSeleccionada && etiquetaSeleccionada && window.ETIQUETAS_DATA) {
                        try {
                            var item = window.ETIQUETAS_DATA.find(function(data) {
                                return data && data.categoria === areaSeleccionada && data.etiqueta === etiquetaSeleccionada;
                            });
                            
                            var descripcion = '--';
                            if (item && item.descripcion) {
                                descripcion = item.descripcion;
                            }
                            
                            currentRec.setValue({
                                fieldId: 'custpage_descripcion',
                                value: descripcion
                            });
                        } catch (e) {
                            log.error('fieldChanged - Buscar descripción', 'Error: ' + e.toString());
                            currentRec.setValue({
                                fieldId: 'custpage_descripcion',
                                value: '--'
                            });
                        }
                    } else {
                        currentRec.setValue({
                            fieldId: 'custpage_descripcion',
                            value: '--'
                        });
                    }
                } catch (e) {
                    log.error('fieldChanged - Etiqueta', 'Error al procesar cambio de Etiqueta: ' + e.toString());
                }
            }
        } catch (e) {
            log.error('fieldChanged', 'Error general en fieldChanged: ' + e.toString());
        }
    }
    
    /**
     * Función que se ejecuta cuando se carga la página
     */
    function pageInit(context) {
        try {
            // La inicialización del campo se hace desde el Suitelet
            // Esta función puede usarse para otras inicializaciones si es necesario
            if (!context || !context.currentRecord) {
                log.error('pageInit', 'Contexto inválido');
                return;
            }
        } catch (e) {
            log.error('pageInit', 'Error en pageInit: ' + e.toString());
        }
    }
    
    return {
        fieldChanged: fieldChanged,
        pageInit: pageInit
    };
});
