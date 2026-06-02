/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 * 
 * Módulo para manejar las búsquedas de registros relacionados con etiquetas
 * Este módulo separa la lógica de búsqueda del Suitelet principal
 */
define(['N/search', 'N/log', 'N/query'], function(search, log, query) {

    var SQL_MISC_RECEPCIONES_LISTA =
        'SELECT ' +
        '  a.id AS interno, ' +
        '  a.trandate AS fecha, ' +
        '  a.tranid AS recepcion, ' +
        '  BUILTIN.DF(f.tranid) AS pedido, ' +
        '  BUILTIN.DF(a.entity) AS cliente, ' +
        '  BUILTIN.DF(a.createdby) AS solicitante, ' +
        '  d.item AS itemid, ' +
        '  BUILTIN.DF(d.item) AS codigo, ' +
        '  BUILTIN.DF(e.displayname) AS descripcion, ' +
        '  d.quantity, ' +
        '  BUILTIN.DF(d.units) AS unidad, ' +
        '  BUILTIN.DF(e.custitem_zi_item_estado) as estatus ' +
        'FROM transaction a ' +
        'LEFT JOIN transactionline d ON a.id = d.transaction ' +
        'LEFT JOIN transaction f ON d.createdfrom = f.id ' +
        'LEFT JOIN item e ON d.item = e.id ' +
        'WHERE a.recordtype = \'itemreceipt\' ' +
        'AND d.taxline = \'F\' ' +
        'AND d.iscogs = \'F\' ' +
        'AND d.linesequencenumber > 0 ' +
        'AND d.quantity > 0';

    var SQL_MISC_LINEAS_POR_RECEPCION =
        'SELECT ' +
        '  a.tranid AS recepcion, ' +
        '  a.trandate AS fecha, ' +
        '  BUILTIN.DF(f.tranid) AS pedido, ' +
        '  BUILTIN.DF(a.entity) AS cliente, ' +
        '  BUILTIN.DF(a.createdby) AS solicitante, ' +
        '  d.item AS itemid, ' +
        '  BUILTIN.DF(d.item) AS codigo, ' +
        '  BUILTIN.DF(e.displayname) AS descripcion, ' +
        '  d.quantity, ' +
        '  BUILTIN.DF(d.units) AS unidad, ' +
        '  BUILTIN.DF(e.custitem_zi_item_estado) as estatus ' +
        'FROM transaction a ' +
        'LEFT JOIN transactionline d ON a.id = d.transaction ' +
        'LEFT JOIN transaction f ON d.createdfrom = f.id ' +
        'LEFT JOIN item e ON d.item = e.id ' +
        'WHERE a.recordtype = \'itemreceipt\' ' +
        'AND a.id = ? ' +
        'AND d.taxline = \'F\' ' +
        'AND d.iscogs = \'F\' ' +
        'AND d.linesequencenumber > 0 ' +
        'AND d.quantity > 0';

    function escapeHtmlCell(val) {
        return String(val === undefined || val === null ? '' : val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function escapeHtmlAttr(val) {
        return String(val === undefined || val === null ? '' : val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatSuiteQLDate(val) {
        if (val === undefined || val === null || val === '') {
            return '';
        }
        try {
            var d = new Date(val);
            if (!isNaN(d.getTime())) {
                return d.toLocaleDateString('es-MX');
            }
        } catch (ignore) { /* vacío */ }
        return String(val);
    }

    /**
     * Lista recepciones / líneas para búsqueda de etiqueta misceláneos (SuiteQL).
     */
    function buscarRecepcionesEtiquetaMiscelaneos(opciones) {
        try {
            var maxResults = opciones && opciones.maxResults ? opciones.maxResults : 1000;
            var mapped = query.runSuiteQL({
                query: SQL_MISC_RECEPCIONES_LISTA
            }).asMappedResults() || [];

            var resultados = [];
            for (var i = 0; i < mapped.length && resultados.length < maxResults; i++) {
                var row = mapped[i];
                resultados.push({
                    interno: row.interno != null ? row.interno : '',
                    fecha: formatSuiteQLDate(row.fecha),
                    recepcion: row.recepcion != null ? String(row.recepcion) : '',
                    pedido: row.pedido != null ? String(row.pedido) : '',
                    cliente: row.cliente != null ? String(row.cliente) : '',
                    solicitante: row.solicitante != null ? String(row.solicitante) : '',
                    codigo: row.codigo != null ? String(row.codigo) : '',
                    descripcion: row.descripcion != null ? String(row.descripcion) : '',
                    quantity: row.quantity != null ? String(row.quantity) : '',
                    unidad: row.unidad != null ? String(row.unidad) : ''
                });
            }
            return resultados;
        } catch (e) {
            log.error('buscarRecepcionesEtiquetaMiscelaneos', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Líneas de una recepción para armar etiquetas misceláneos (una hoja por línea).
     */
    function buscarLineasRecepcionMiscelaneos(internalId) {
        try {
            if (internalId === undefined || internalId === null || internalId === '') {
                return [];
            }
            var numericId = Number(internalId);
            if (isNaN(numericId)) {
                return [];
            }
            var mapped = query.runSuiteQL({
                query: SQL_MISC_LINEAS_POR_RECEPCION,
                params: [numericId]
            }).asMappedResults() || [];

            var lineas = [];
            for (var i = 0; i < mapped.length; i++) {
                var row = mapped[i];
                lineas.push({
                    itemid: row.itemid != null ? row.itemid : '',
                    codigo: row.codigo != null ? String(row.codigo) : '',
                    descripcion: row.descripcion != null ? String(row.descripcion) : '',
                    quantity: row.quantity != null ? String(row.quantity) : '',
                    cliente: row.cliente != null ? String(row.cliente) : '',
                    fecha: formatSuiteQLDate(row.fecha),
                    unidad: row.unidad != null ? String(row.unidad) : '',
                    solicitante: row.solicitante != null ? String(row.solicitante) : '',
                    recepcion: row.recepcion != null ? String(row.recepcion) : '',
                    pedido: row.pedido != null ? String(row.pedido) : '',
                    estatus: row.estatus != null ? String(row.estatus) : ''
                });
            }
            return lineas;
        } catch (e) {
            log.error('buscarLineasRecepcionMiscelaneos', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Tabla de resultados: columna interno solo en data-id (checkbox); sin columna visible de interno.
     */
    function generarTablaResultadosMiscelaneos(resultados) {
        try {
            var tablaHTML = '<div class="table-responsive mt-3">' +
                '<table class="table table-striped table-hover table-bordered" id="tablaResultados">' +
                '<thead class="table-dark"><tr>' +
                '<th style="width: 50px;"><input type="checkbox" id="checkTodos" title="Seleccionar todos"></th>' +
                '<th>Fecha</th>' +
                '<th>Recepción</th>' +
                '<th>Pedido</th>' +
                '<th>Cliente</th>' +
                '<th>Solicitante</th>' +
                '<th>Código</th>' +
                '<th>Descripción</th>' +
                '<th>Cantidad</th>' +
                '<th>Unidad</th>' +
                '</tr></thead><tbody>';

            if (!resultados || resultados.length === 0) {
                tablaHTML += '<tr><td colspan="10" class="text-center">No se encontraron resultados.</td></tr>';
            } else {
                resultados.forEach(function(r, index) {
                    var internoAttr = escapeHtmlAttr(r.interno);
                    tablaHTML += '<tr>' +
                        '<td><input type="checkbox" class="check-fila" data-id="' + internoAttr + '" data-index="' + index + '"></td>' +
                        '<td>' + escapeHtmlCell(r.fecha) + '</td>' +
                        '<td>' + escapeHtmlCell(r.recepcion) + '</td>' +
                        '<td>' + escapeHtmlCell(r.pedido) + '</td>' +
                        '<td>' + escapeHtmlCell(r.cliente) + '</td>' +
                        '<td>' + escapeHtmlCell(r.solicitante) + '</td>' +
                        '<td>' + escapeHtmlCell(r.codigo) + '</td>' +
                        '<td>' + escapeHtmlCell(r.descripcion) + '</td>' +
                        '<td>' + escapeHtmlCell(r.quantity) + '</td>' +
                        '<td>' + escapeHtmlCell(r.unidad) + '</td>' +
                        '</tr>';
                });
            }

            tablaHTML += '</tbody></table></div>';
            return tablaHTML;
        } catch (e) {
            log.error('generarTablaResultadosMiscelaneos', 'Error: ' + e.toString());
            return '<div class="alert alert-danger mt-3">Error al generar la tabla: ' + escapeHtmlCell(e.toString()) + '</div>';
        }
    }
    
    /**
     * Ejecuta una búsqueda para etiquetas de Aprobación y Rechazo
     * @param {Object} filtros - Objeto con los filtros de búsqueda
     * @param {string} filtros.areaId - ID del área seleccionada
     * @param {string} filtros.etiquetaTexto - Texto de la etiqueta seleccionada
     * @param {Object} opciones - Opciones adicionales de búsqueda (paginación, ordenamiento, etc.)
     * @returns {Array} Array de objetos con los resultados de la búsqueda
     */
    function buscarAprobacionRechazo(filtros, opciones) {
        try {
            if (!filtros || !filtros.areaId || !filtros.etiquetaTexto) {
                log.error('buscarAprobacionRechazo', 'Filtros incompletos');
                return [];
            }

            var resultados = [];
            
            // Determinar qué tipo de búsqueda ejecutar según la etiqueta
            var etiquetaTexto = String(filtros.etiquetaTexto).trim();
            log.error('buscarAprobacionRechazo', 'etiquetaTexto: ' + etiquetaTexto);
            
            if (etiquetaTexto === 'Etiqueta de Aprobación') {
                resultados = buscarRegistrosAprobacion(filtros, opciones);
            } else if (etiquetaTexto === 'Etiqueta de Rechazo') {
                resultados = buscarRegistrosRechazo(filtros, opciones);
            } else {
                log.error('buscarAprobacionRechazo', 'Tipo de etiqueta no reconocido: ' + etiquetaTexto);
                return [];
            }

            return resultados;
        } catch (e) {
            log.error('buscarAprobacionRechazo', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Busca registros para etiquetas de Aprobación
     * @param {Object} filtros - Filtros de búsqueda
     * @param {Object} opciones - Opciones adicionales
     * @returns {Array} Array de resultados
     */
    function buscarRegistrosAprobacion(filtros, opciones) {
        try {
            var resultados = [];
            
            var qualityInspectionQueueSearchFilters = [
                ['lastmodified', 'within', 'thismonth'],
                'AND',
                ['custrecord_qm_queue_status', 'anyof', '3'],
                'AND',
                ['custrecord_qm_queue_context.custrecord_qm_item_spec_context', 'anyof', '1']
            ];
            var qualityInspectionQueueSearchColUbicacion = search.createColumn({ name: 'custrecord_qm_queue_location' });
            var qualityInspectionQueueSearchColOrden = search.createColumn({ name: 'custrecord_qm_queue_transaction', sort: search.Sort.ASC });
            var qualityInspectionQueueSearchColEjecucion = search.createColumn({ name: 'custrecord_qm_queue_transaction_inv' });
            var qualityInspectionQueueSearchColProveedor = search.createColumn({ name: 'custrecord_qm_queue_vendor' });
            var qualityInspectionQueueSearchColInspectionQueueRecordParentLote = search.createColumn({ name: 'custrecord_qm_quality_data_lotnumber', join: 'custrecord_qm_quality_data_queue' });
            var qualityInspectionQueueSearchColArticulo = search.createColumn({ name: 'custrecord_qm_queue_item', sort: search.Sort.ASC });
            var qualityInspectionQueueSearchColItemNombre = search.createColumn({ name: 'displayname', join: 'custrecord_qm_queue_item' });
            var qualityInspectionQueueSearchColEspecificacion = search.createColumn({ name: 'custrecord_qm_queue_spec' });
            var qualityInspectionQueueSearchColInspectionQueueRecordParentEstado = search.createColumn({ name: 'custrecord_qm_quality_data_status', join: 'custrecord_qm_quality_data_queue' });
            var qualityInspectionQueueSearchColCantidad = search.createColumn({ name: 'custrecord_qm_queue_qty' });

            var searchObj = search.create({
                type: 'customrecord_qm_queue',
                filters: qualityInspectionQueueSearchFilters,
                columns: [
                    qualityInspectionQueueSearchColUbicacion,
                    qualityInspectionQueueSearchColOrden,
                    qualityInspectionQueueSearchColEjecucion,
                    qualityInspectionQueueSearchColProveedor,
                    qualityInspectionQueueSearchColInspectionQueueRecordParentLote,
                    qualityInspectionQueueSearchColArticulo,
                    qualityInspectionQueueSearchColItemNombre,
                    qualityInspectionQueueSearchColEspecificacion,
                    qualityInspectionQueueSearchColInspectionQueueRecordParentEstado,
                    qualityInspectionQueueSearchColCantidad
                ]
            });

            // Aplicar opciones de paginación si existen
            var maxResults = opciones && opciones.maxResults ? opciones.maxResults : 1000;

            searchObj.run().each(function(result) {
                try 
                {

                    resultados.push({
                        id: result.id,
                        ubicacion: result.getText(qualityInspectionQueueSearchColUbicacion) || '',
                        orden: result.getText(qualityInspectionQueueSearchColOrden).replace('Orden de compra #', '') || '',
                        ejecucion: result.getText(qualityInspectionQueueSearchColEjecucion).replace('Recepción de artículo #', '')  || '',
                        proveedor: result.getText(qualityInspectionQueueSearchColProveedor) || result.getValue(qualityInspectionQueueSearchColProveedor) || '',
                        lote: result.getValue(qualityInspectionQueueSearchColInspectionQueueRecordParentLote) || '',
                        articulo: result.getText(qualityInspectionQueueSearchColArticulo) || result.getValue(qualityInspectionQueueSearchColArticulo) || '',
                        itemNombre: result.getValue(qualityInspectionQueueSearchColItemNombre) || '',
                        especificacion: result.getText(qualityInspectionQueueSearchColEspecificacion) || result.getValue(qualityInspectionQueueSearchColEspecificacion) || '',
                        estado: result.getText(qualityInspectionQueueSearchColInspectionQueueRecordParentEstado) || '',
                        cantidad: result.getValue(qualityInspectionQueueSearchColCantidad) || ''
                    });
                    
                    // Limitar resultados si se especificó maxResults
                    if (resultados.length >= maxResults) {
                        return false;
                    }
                    return true;
                } catch (e) {
                    log.error('buscarRegistrosAprobacion - each', 'Error: ' + e.toString());
                    return true;
                }
            });

            log.error('buscarRegistrosAprobacion', 'resultados: ' + resultados);
            return resultados;
        } catch (e) {
            log.error('buscarRegistrosAprobacion', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Busca registros para etiquetas de Rechazo
     * @param {Object} filtros - Filtros de búsqueda
     * @param {Object} opciones - Opciones adicionales
     * @returns {Array} Array de resultados
     */
    function buscarRegistrosRechazo(filtros, opciones) {
        try {
            var resultados = [];
            
            var qualityInspectionQueueSearchFilters = [
                ['lastmodified', 'within', 'thismonth'],
                'AND',
                ['custrecord_qm_queue_status', 'anyof', '4'],
                'AND',
                ['custrecord_qm_queue_context.custrecord_qm_item_spec_context', 'anyof', '1']
            ];
            
            var qualityInspectionQueueSearchColUbicacion = search.createColumn({ name: 'custrecord_qm_queue_location' });
            var qualityInspectionQueueSearchColOrden = search.createColumn({ name: 'custrecord_qm_queue_transaction', sort: search.Sort.ASC });
            var qualityInspectionQueueSearchColEjecucion = search.createColumn({ name: 'custrecord_qm_queue_transaction_inv' });
            var qualityInspectionQueueSearchColProveedor = search.createColumn({ name: 'custrecord_qm_queue_vendor' });
            var qualityInspectionQueueSearchColInspectionQueueRecordParentLote = search.createColumn({ name: 'custrecord_qm_quality_data_lotnumber', join: 'custrecord_qm_quality_data_queue' });
            var qualityInspectionQueueSearchColArticulo = search.createColumn({ name: 'custrecord_qm_queue_item', sort: search.Sort.ASC });
            var qualityInspectionQueueSearchColItemNombre = search.createColumn({ name: 'displayname', join: 'custrecord_qm_queue_item' });
            var qualityInspectionQueueSearchColEspecificacion = search.createColumn({ name: 'custrecord_qm_queue_spec' });
            var qualityInspectionQueueSearchColInspectionQueueRecordParentEstado = search.createColumn({ name: 'custrecord_qm_quality_data_status', join: 'custrecord_qm_quality_data_queue' });
            var qualityInspectionQueueSearchColCantidad = search.createColumn({ name: 'custrecord_qm_queue_qty' });
            var searchObj = search.create({
                type: 'customrecord_qm_queue',
                filters: qualityInspectionQueueSearchFilters,
                columns: [
                    qualityInspectionQueueSearchColUbicacion,
                    qualityInspectionQueueSearchColOrden,
                    qualityInspectionQueueSearchColEjecucion,
                    qualityInspectionQueueSearchColProveedor,
                    qualityInspectionQueueSearchColInspectionQueueRecordParentLote,
                    qualityInspectionQueueSearchColArticulo,
                    qualityInspectionQueueSearchColItemNombre,
                    qualityInspectionQueueSearchColEspecificacion,
                    qualityInspectionQueueSearchColInspectionQueueRecordParentEstado,
                    qualityInspectionQueueSearchColCantidad
                ]
            });

            // Aplicar opciones de paginación si existen
            var maxResults = opciones && opciones.maxResults ? opciones.maxResults : 1000;

            searchObj.run().each(function(result) {
                try {
                    resultados.push({
                        id: result.id,
                        ubicacion: result.getText(qualityInspectionQueueSearchColUbicacion) || '',
                        orden: result.getText(qualityInspectionQueueSearchColOrden).replace('Orden de compra #', '') || '',
                        ejecucion: result.getText(qualityInspectionQueueSearchColEjecucion).replace('Recepción de artículo #', '') || '',
                        proveedor: result.getText(qualityInspectionQueueSearchColProveedor) || result.getValue(qualityInspectionQueueSearchColProveedor) || '',
                        lote: result.getValue(qualityInspectionQueueSearchColInspectionQueueRecordParentLote) || '',
                        articulo: result.getText(qualityInspectionQueueSearchColArticulo) || result.getValue(qualityInspectionQueueSearchColArticulo) || '',
                        itemNombre: result.getValue(qualityInspectionQueueSearchColItemNombre) || '',
                        especificacion: result.getText(qualityInspectionQueueSearchColEspecificacion) || result.getValue(qualityInspectionQueueSearchColEspecificacion) || '',
                        estado: result.getText(qualityInspectionQueueSearchColInspectionQueueRecordParentEstado) || '',
                        cantidad: result.getValue(qualityInspectionQueueSearchColCantidad) || ''
                    });
                    
                    // Limitar resultados si se especificó maxResults
                    if (resultados.length >= maxResults) {
                        return false;
                    }
                    return true;
                } catch (e) {
                    log.error('buscarRegistrosRechazo - each', 'Error: ' + e.toString());
                    return true;
                }
            });

            return resultados;
        } catch (e) {
            log.error('buscarRegistrosRechazo', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Genera el HTML de una tabla para mostrar resultados de Aprobación/Rechazo
     * @param {Array} resultados - Array de resultados de la búsqueda
     * @param {string} tipoEtiqueta - Tipo de etiqueta ('Aprobación' o 'Rechazo')
     * @returns {string} HTML de la tabla
     */
    function generarTablaResultados(resultados, tipoEtiqueta) {
        try {
            var tipo = String(tipoEtiqueta).trim();
            var esAprobacion = tipo === 'Etiqueta de Aprobación';
            
            var tablaHTML = '<div class="table-responsive mt-3">' +
                '<table class="table table-striped table-hover table-bordered" id="tablaResultados">' +
                '<thead class="table-dark">' +
                '<tr>';

            // Columna 0: Checkbox
            tablaHTML += '<th style="width: 50px;"><input type="checkbox" id="checkTodos" title="Seleccionar todos"></th>';
            
            // Encabezados comunes para ambos tipos
            tablaHTML += 
                '<th>Ubicación</th>' +
                '<th>Orden</th>' +
                '<th>Ejecución</th>' +
                '<th>Proveedor</th>' +
                '<th>Lote</th>' +
                '<th>Artículo</th>' +
                '<th>Nombre Item</th>' +
                '<th>Cantidad</th>' +
                '<th>Especificación</th>' +
                '<th>Estado</th>';

            tablaHTML += '</tr></thead><tbody>';

            // Filas de datos
            if (!resultados || resultados.length === 0) {
                tablaHTML += '<tr><td colspan="10" class="text-center">No se encontraron resultados.</td></tr>';
            } else {
                resultados.forEach(function(resultado, index) {
                    tablaHTML += '<tr>';
                    
                    // Columna 0: Checkbox
                    tablaHTML += '<td><input type="checkbox" class="check-fila" data-id="' + (resultado.id || '') + '" data-index="' + index + '"></td>';
                    
                    // Resto de columnas
                    tablaHTML += 
                        '<td>' + (resultado.ubicacion || '') + '</td>' +
                        '<td>' + (resultado.orden || '') + '</td>' +
                        '<td>' + (resultado.ejecucion || '') + '</td>' +
                        '<td>' + (resultado.proveedor || '') + '</td>' +
                        '<td>' + (resultado.lote || '') + '</td>' +
                        '<td>' + (resultado.articulo || '') + '</td>' +
                        '<td>' + (resultado.itemNombre || '') + '</td>' +
                        '<td>' + (resultado.cantidad || '') + '</td>' +
                        '<td>' + (resultado.especificacion || '') + '</td>' +
                        '<td>' + (resultado.estado || '') + '</td>';
                    
                    tablaHTML += '</tr>';
                });
            }

            tablaHTML += '</tbody></table></div>';

            return tablaHTML;
        } catch (e) {
            log.error('generarTablaResultados', 'Error: ' + e.toString());
            return '<div class="alert alert-danger mt-3">Error al generar la tabla: ' + e.toString() + '</div>';
        }
    }

    /**
     * Busca órdenes de venta para Distribución (Ticket caja / Ticket parcial)
     * @param {Object} filtros - Filtros (areaId, etiquetaTexto)
     * @param {Object} opciones - maxResults, etc.
     * @returns {Array} [{ id, fecha, cliente, folio, ubicacion, importe }, ...]
     */
    function buscarOrdenesVentaDistribucion(filtros, opciones) {
        try {
            var resultados = [];
            var maxResults = (opciones && opciones.maxResults) ? opciones.maxResults : 1000;
            var searchObj = search.create({
                type: search.Type.SALES_ORDER,
                filters: [
                    ['mainline', 'is', 'T']
                ],
                columns: [
                    search.createColumn({ name: 'internalid', label: 'ID' }),
                    search.createColumn({ name: 'trandate' }),
                    search.createColumn({ name: 'entity' }),
                    search.createColumn({ name: 'tranid' }),
                    search.createColumn({ name: 'location' }),
                    search.createColumn({ name: 'total' })
                ]
            });
            searchObj.run().each(function(result) {
                var trandateVal = result.getValue({ name: 'trandate' });
                var fechaStr = trandateVal ? (function(d) {
                    try {
                        var dt = new Date(d);
                        return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('es-MX');
                    } catch (e) { return ''; }
                })(trandateVal) : '';
                resultados.push({
                    id: result.getValue({ name: 'internalid' }),
                    fecha: fechaStr || trandateVal || '',
                    cliente: result.getText({ name: 'entity' }) || result.getValue({ name: 'entity' }) || '',
                    folio: result.getValue({ name: 'tranid' }) || '',
                    ubicacion: result.getText({ name: 'location' }) || result.getValue({ name: 'location' }) || '',
                    importe: result.getValue({ name: 'total' }) || ''
                });
                if (resultados.length >= maxResults) return false;
                return true;
            });
            return resultados;
        } catch (e) {
            log.error('buscarOrdenesVentaDistribucion', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Genera HTML de tabla para resultados de Distribución (ID, Fecha, Cliente, Folio OV, Ubicación, Importe)
     * @param {Array} resultados - Array de { id, fecha, cliente, folio, ubicacion, importe }
     * @returns {string} HTML de la tabla
     */
    function generarTablaResultadosDistribucion(resultados) {
        try {
            var tablaHTML = '<div class="table-responsive mt-3">' +
                '<table class="table table-striped table-hover table-bordered" id="tablaResultados">' +
                '<thead class="table-dark"><tr>' +
                '<th style="width: 50px;"><input type="checkbox" id="checkTodos" title="Seleccionar todos"></th>' +
                '<th>ID</th>' +
                '<th>Fecha</th>' +
                '<th>Cliente</th>' +
                '<th>Folio Orden de Venta</th>' +
                '<th>Ubicación</th>' +
                '<th>Importe</th>' +
                '</tr></thead><tbody>';
            if (!resultados || resultados.length === 0) {
                tablaHTML += '<tr><td colspan="7" class="text-center">No se encontraron resultados.</td></tr>';
            } else {
                resultados.forEach(function(r, index) {
                    tablaHTML += '<tr>' +
                        '<td><input type="checkbox" class="check-fila" data-id="' + (r.id || '') + '" data-index="' + index + '"></td>' +
                        '<td>' + (r.id || '') + '</td>' +
                        '<td>' + (r.fecha || '') + '</td>' +
                        '<td>' + (r.cliente || '') + '</td>' +
                        '<td>' + (r.folio || '') + '</td>' +
                        '<td>' + (r.ubicacion || '') + '</td>' +
                        '<td>' + (r.importe || '') + '</td>' +
                        '</tr>';
                });
            }
            tablaHTML += '</tbody></table></div>';
            return tablaHTML;
        } catch (e) {
            log.error('generarTablaResultadosDistribucion', 'Error: ' + e.toString());
            return '<div class="alert alert-danger mt-3">Error al generar la tabla: ' + e.toString() + '</div>';
        }
    }

    /**
     * Busca líneas (ítems) de una orden de venta para Ticket parcial.
     * @param {string|number} transactionId - Internal ID de la orden de venta
     * @returns {Array} [{ codigo, descripcion, ubi, cant, udm }, ...]
     */
    function buscarLineasOrdenVenta(transactionId) {
        try {
            if (transactionId === undefined || transactionId === null || transactionId === '') return [];
            var items = [];
            var searchObj = search.create({
                type: search.Type.SALES_ORDER,
                filters: [
                    ['mainline', 'is', 'F'],
                    'AND',
                    ['internalid', 'anyof', String(transactionId)],
                    'AND',
                    ['taxline', 'is', 'F'],
                ],
                columns: [
                    search.createColumn({ name: 'item' }),
                    search.createColumn({ name: 'displayname', join: 'item' }),
                    search.createColumn({ name: 'quantity' }),
                    search.createColumn({ name: 'locationnohierarchy' }),
                    search.createColumn({ name: 'unitabbreviation' })
                ]
            });
            searchObj.run().each(function(result) {
                items.push({
                    codigo: result.getText({ name: 'item' }) || '',
                    descripcion: result.getValue({ name: 'displayname', join: 'item' }) || '',
                    ubi: result.getText({ name: 'locationnohierarchy' }) || result.getValue({ name: 'locationnohierarchy' }) || '',
                    cant: result.getValue({ name: 'quantity' }) || '',
                    udm: result.getText({ name: 'unitabbreviation' }) || result.getValue({ name: 'unitabbreviation' }) || ''
                });
                return true;
            });
            return items;
        } catch (e) {
            log.error('buscarLineasOrdenVenta', 'Error: ' + e.toString());
            return [];
        }
    }

    /**
     * Dirección de envío de una transacción (ej. OV) vía SuiteQL; primera fila.
     */
    function buscarDireccionEnvioPorTransaccion(internalId) {
        try {
            if (internalId === undefined || internalId === null || internalId === '') {
                return null;
            }
            var nid = Number(internalId);
            if (isNaN(nid)) {
                return null;
            }
            var sql =
                'SELECT ' +
                '  b.addressee AS nombre, ' +
                '  b.custrecord_streetname AS calle, ' +
                '  b.custrecord_streetnum AS numero, ' +
                '  b.custrecord_floor AS piso, ' +
                '  b.custrecord_unit AS interior, ' +
                '  b.custrecord_colonia AS colonia, ' +
                '  b.custrecord_village AS municipio, ' +
                '  b.zip, ' +
                '  b.city, ' +
                '  g.fullname AS estado, ' +
                '  f.name AS pais ' +
                'FROM transaction a ' +
                'LEFT JOIN TransactionShippingAddress b ON a.shippingaddress = b.nkey ' +
                'LEFT JOIN state g ON b.state = g.shortname ' +
                'LEFT JOIN country f ON b.country = f.id ' +
                'WHERE a.id = ?';
            var mapped = query.runSuiteQL({ query: sql, params: [nid] }).asMappedResults() || [];
            return mapped.length ? mapped[0] : null;
        } catch (e) {
            log.error('buscarDireccionEnvioPorTransaccion', 'Error: ' + e.toString());
            return null;
        }
    }

    function buscarDireccionEnvioPorTransaccionTicket(tranid) {
        try {

            var tranidStr = String(tranid).trim();

            var sql =
                'SELECT ' +
                '  b.addressee AS nombre, ' +
                '  b.custrecord_streetname AS calle, ' +
                '  b.custrecord_streetnum AS numero, ' +
                '  b.custrecord_floor AS piso, ' +
                '  b.custrecord_unit AS interior, ' +
                '  b.custrecord_colonia AS colonia, ' +
                '  b.custrecord_village AS municipio, ' +
                '  b.zip, ' +
                '  b.city, ' +
                '  g.fullname AS estado, ' +
                '  f.name AS pais ' +
                'FROM transaction a ' +
                'LEFT JOIN TransactionShippingAddress b ON a.shippingaddress = b.nkey ' +
                'LEFT JOIN state g ON b.state = g.shortname ' +
                'LEFT JOIN country f ON b.country = f.id ' +
                'WHERE a.tranid = ?';
            var tranidSql = tranidStr.replace(/'/g, "''");
            var sqlCompleto = sql.replace('?', "'" + tranidSql + "'");
            var mapped = query.runSuiteQL({ query: sql, params: [tranidStr] }).asMappedResults() || [];
            return mapped.length ? mapped[0] : null;
        } catch (e) {
            log.error('buscarDireccionEnvioPorTransaccionTicket', 'Error: ' + e.toString());
            return null;
        }
    }

    function trimValDireccion(val) {
        if (val === undefined || val === null) {
            return '';
        }
        return String(val).trim();
    }

    /** Cada palabra con inicial mayúscula; C.P. / C.P conservan ambas letras en mayúsculas. */
    function capitalizarPalabraDireccion(palabra) {
        var p = trimValDireccion(palabra);
        if (!p) {
            return '';
        }
        if (/^c\.p\.?$/i.test(p)) {
            return 'C.P.';
        }
        return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    }

    function capitalizarPalabrasDireccion(texto) {
        var t = trimValDireccion(texto);
        if (!t) {
            return '';
        }
        return t.split(/\s+/).map(function(palabra) {
            return capitalizarPalabraDireccion(palabra);
        }).join(' ');
    }

    /** Por línea: capitaliza cada palabra en cada tramo separado por coma. */
    function formatearLineaDireccionTicket(linea) {
        if (!trimValDireccion(linea)) {
            return '';
        }
        var partes = String(linea).split(',');
        var armadas = [];
        for (var pi = 0; pi < partes.length; pi++) {
            var frag = capitalizarPalabrasDireccion(partes[pi]);
            if (frag) {
                armadas.push(frag);
            }
        }
        return armadas.join(',');
    }

    /**
     * Aplica capitalización por palabra a un texto multilínea de dirección.
     */
    function formatearTextoDireccionTicket(direccionRaw) {
        try {
            if (!trimValDireccion(direccionRaw)) {
                return '';
            }
            var normalizado = String(direccionRaw).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
            var bloques = normalizado.split('\n');
            var salida = [];
            for (var bi = 0; bi < bloques.length; bi++) {
                var lin = formatearLineaDireccionTicket(bloques[bi]);
                if (lin) {
                    salida.push(lin);
                }
            }
            return salida.join('\n');
        } catch (e) {
            log.error('formatearTextoDireccionTicket', 'Error: ' + e.toString());
            return trimValDireccion(direccionRaw);
        }
    }

    /**
     * Arma texto multilínea para tickets (parcial / caja) a partir del query de dirección.
     */
    function construirDireccionRawTicketParcial(row) {
        try {
            if (!row) {
                return '';
            }
            function trimVal(val) {
                return trimValDireccion(val);
            }
            var nombre = trimVal(row.nombre);
            var calle = trimVal(row.calle);
            var numero = trimVal(row.numero);
            var piso = trimVal(row.piso);
            var interior = trimVal(row.interior);
            var colonia = trimVal(row.colonia);
            var municipio = trimVal(row.municipio);
            var zip = trimVal(row.zip);
            var city = trimVal(row.city);
            var estado = trimVal(row.estado);
            var pais = trimVal(row.pais);

            var direccionRaw = '';
            if (nombre) {
                direccionRaw += nombre;
            }
            if (calle) {
                direccionRaw += '\n' + calle;
            }
            if (numero) {
                direccionRaw += ' ' + numero;
            }
            if (piso) {
                direccionRaw += '\n' + piso;
            }
            if (piso && interior) {
                direccionRaw += ',' + interior;
            }
            if (colonia) {
                direccionRaw += '\n' + colonia;
            }
            if (municipio) {
                direccionRaw += ',' + municipio;
            }
            if (city) {
                direccionRaw += '\n' + city;
            }
            if (zip) {
                direccionRaw += ', C.P. ' + zip;
            }
            if (estado) {
                direccionRaw += '\n' + estado;
            }
            if (pais) {
                direccionRaw += ',' + pais;
            }
            return formatearTextoDireccionTicket(direccionRaw);
        } catch (e) {
            log.error('construirDireccionRawTicketParcial', 'Error: ' + e.toString());
            return '';
        }
    }

    /**
     * Misma SuiteQL y tabla que misceláneos (recepciones + líneas por internal id).
     * Expuesto con nombre propio para Etiqueta de Identificación Materiales.
     */
    var buscarRecepcionesEtiquetaIdentificacionMateriales = buscarRecepcionesEtiquetaMiscelaneos;
    var buscarLineasRecepcionIdentificacionMateriales = buscarLineasRecepcionMiscelaneos;
    var generarTablaResultadosIdentificacionMateriales = generarTablaResultadosMiscelaneos;

    return {
        buscarAprobacionRechazo: buscarAprobacionRechazo,
        generarTablaResultados: generarTablaResultados,
        buscarOrdenesVentaDistribucion: buscarOrdenesVentaDistribucion,
        generarTablaResultadosDistribucion: generarTablaResultadosDistribucion,
        buscarLineasOrdenVenta: buscarLineasOrdenVenta,
        buscarRecepcionesEtiquetaMiscelaneos: buscarRecepcionesEtiquetaMiscelaneos,
        buscarLineasRecepcionMiscelaneos: buscarLineasRecepcionMiscelaneos,
        generarTablaResultadosMiscelaneos: generarTablaResultadosMiscelaneos,
        buscarRecepcionesEtiquetaIdentificacionMateriales: buscarRecepcionesEtiquetaIdentificacionMateriales,
        buscarLineasRecepcionIdentificacionMateriales: buscarLineasRecepcionIdentificacionMateriales,
        generarTablaResultadosIdentificacionMateriales: generarTablaResultadosIdentificacionMateriales,
        buscarDireccionEnvioPorTransaccion: buscarDireccionEnvioPorTransaccion,
        buscarDireccionEnvioPorTransaccionTicket: buscarDireccionEnvioPorTransaccionTicket,
        construirDireccionRawTicketParcial: construirDireccionRawTicketParcial,
        formatearTextoDireccionTicket: formatearTextoDireccionTicket
    };
});
