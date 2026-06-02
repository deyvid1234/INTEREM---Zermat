/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 */
define(['N/ui/serverWidget','N/log','N/search','N/record','N/render','N/file','N/query','./BusquedasEtiquetas'], 
    function(serverWidget, log, search, record, render, file, query, busquedasEtiquetas) {
    
    /**
     * Obtiene las áreas de la lista personalizada usando búsqueda
     */
    function getAreasFromList() {
        try {
            var areas = [];
            
            // Usar search.create para obtener los valores de la lista personalizada
            var listSearch = search.create({
                type: 'customlist_cat_etiq',
                filters: [],
                columns: [
                    search.createColumn({
                        name: 'name',
                        sort: search.Sort.ASC
                    })
                ]
            });
            
            listSearch.run().each(function(result) {
                try {
                    var valueId = result.id;
                    var valueName = result.getValue('name') || result.getText('name');
                    
                    if (valueId && valueName) {
                        areas.push({
                            id: valueId,
                            name: valueName
                        });
                    }
                    return true;
                } catch (e) {
                    log.error('getAreasFromList - each', 'Error: ' + e.toString());
                    return true;
                }
            });
            
            return areas.sort(function(a, b) {
                return a.name.localeCompare(b.name);
            });
        } catch (e) {
            log.error('getAreasFromList', 'Error al obtener áreas: ' + e.toString());
            return [];
        }
    }

    /**
     * Obtiene las etiquetas según el área seleccionada
     */
    function getEtiquetasPorArea(areaId) {
        try {
            if (!areaId) {
                return [];
            }
            var etiquetas = [];
            var searchObj = search.create({
                type: 'customrecord_b1_list_etiquetas',
                filters: [
                    ['custrecord_b1_conf_main', 'anyof', '1'],
                    'AND',
                    ['custrecord_bq_cat', 'anyof', areaId]
                ],
                columns: [
                    search.createColumn({
                        name: 'custrecord_b1_etiqueta',
                        sort: search.Sort.ASC
                    })
                ]
            });          
            searchObj.run().each(function(result) {
                try {
                    var etiqueta = result.getValue('custrecord_b1_etiqueta');
                    if (etiqueta) {
                        etiquetas.push({
                            id: result.id,
                            name: etiqueta
                        });
                    }
                    return true;
                } catch (e) {
                    log.error('getEtiquetasPorArea - each', 'Error: ' + e.toString());
                    return true;
                }
            });
            
            return etiquetas;
        } catch (e) {
            log.error('getEtiquetasPorArea', 'Error al obtener etiquetas: ' + e.toString());
            return [];
        }
    }

    /**
     * Obtiene la descripción según el área y etiqueta seleccionadas
     */
    function getDescripcionPorAreaYEtiqueta(areaId, etiquetaTexto) {
        try {
            if (!areaId || !etiquetaTexto) {
                return '';
            }

            var searchObj = search.create({
                type: 'customrecord_b1_list_etiquetas',
                filters: [
                    ['custrecord_b1_conf_main', 'anyof', '1'],
                    'AND',
                    ['custrecord_bq_cat', 'anyof', areaId],
                    'AND',
                    ['custrecord_b1_etiqueta', 'is', etiquetaTexto]
                ],
                columns: [
                    search.createColumn({
                        name: 'custrecord_b1_medidas'
                    })
                ]
            });
            
            var descripcion = 'N/D';
            searchObj.run().each(function(result) {
                try {
                        descripcion = result.getValue('custrecord_b1_medidas') || 'N/D';
                        return false; // Detener la búsqueda al encontrar el primero
                } catch (e) {
                    log.error('getDescripcionPorAreaYEtiqueta - each', 'Error: ' + e.toString());
                    return true;
                }
            });
            
            return descripcion;
        } catch (e) {
            log.error('getDescripcionPorAreaYEtiqueta', 'Error al obtener descripción: ' + e.toString());
            return '';
        }
    }

    /**
     * Obtiene el nombre de la función de generación de etiqueta según el área y etiqueta seleccionadas
     * Este mapeo permite parametrizar qué función usar para cada combinación
     */
    function obtenerFuncionGeneracion(areaNombre, etiquetaNombre) {
        try {
            // Mapeo parametrizado: Área -> Etiqueta -> Función
            var mapeoFunciones = {
                'Calidad': {
                    'Etiqueta de Rechazo': 'generarEtiquetaRechazoHTML',
                    'Etiqueta de Aprobación': 'generarEtiquetaAprobacionHTML'
                },
                'Distribución': {
                    'Ticket caja': 'generarTicketCajaHTML',
                    'Ticket parcial': 'generarEtiquetaTicketParcialHTML',
                    'Identificación de pallets': 'EtiquetaPallets'
                },
                'Inventarios': {
                    'Marbete conteo inventarios': 'GenerarMarbetes'
                },
                'Nuevos Negocios': {
                    'Etiqueta Caja Shasa': 'EtiquetaSasha',
                    'Etiqueta Caja Santory': 'EtiquetaSantory',
                    'Etiqueta Caja Ilusión': 'EtiquetaIlusion',
                    'Etiqueta Caja Coppel': 'EtiquetaCoope',
                    'Etiqueta Caja Suburbia': 'EtiquetaSuburbia',
                    'Etiqueta Señor Frogs': 'EtiquetaFrogs',
                    'Etiqueta Prepack Santory': 'EtiquetaPrePackSantory',
                    'Etiqueta predistribución Shasa': 'EtiquetaPredistribucionSasha',
                    'Etiqueta cliente NNE- Suburbia. Entrega Mercancí­a': 'EtiquetaSuburbiaEntrega'
                },
                'Producción': {
                    'Etiqueta Identificación Contenedor PT': 'EtiquetaContenedor',
                    'Hoja Identificación PT': 'EtiquetaIdentificacionPT'
                },
                'Recepción Componentes': {
                    'ZMT_IMPRESION_ETIQUETA_MAESTRA_MAT_PRIM_SEMINS': 'EtiquetaIdentificacionMateria',
                    'Etiqueta Identificación Contenedor Maquila': 'EtiquetaContenedor',
                    'Etiqueta de Identificación Materiales': 'EtiquetaIdentificacionMateriales',
                    'ZMT_IMPRESION_ETIQUETA_MISCELANEOS': 'EtiquetaMiscelaneos'
                }
                
            };

            // Normalizar nombres (eliminar espacios extra y convertir a título)
            var areaNormalizada = areaNombre ? String(areaNombre).trim() : '';
            var etiquetaNormalizada = etiquetaNombre ? String(etiquetaNombre).trim() : '';

            // Buscar en el mapeo
            if (mapeoFunciones[areaNormalizada] && mapeoFunciones[areaNormalizada][etiquetaNormalizada]) {
                return mapeoFunciones[areaNormalizada][etiquetaNormalizada];
            }

            // Valor por defecto si no se encuentra en el mapeo
            return 'generarEtiquetaAprobacionHTML';
        } catch (e) {
            log.error('obtenerFuncionGeneracion', 'Error: ' + e.toString());
            return 'generarEtiquetaAprobacionHTML';
        }
    }

    /**
     * Genera el HTML de la etiqueta usando la función correspondiente según el área y etiqueta
     */
    function generarEtiquetaHTML(datos, areaNombre, etiquetaNombre) {
        try 
        {
            var nombreFuncion = obtenerFuncionGeneracion(areaNombre, etiquetaNombre);

            // Mapeo de nombres de funciones a las funciones reales
            var funciones = {
                'generarEtiquetaAprobacionHTML': generarEtiquetaAprobacionHTML,
                'generarEtiquetaRechazoHTML': generarEtiquetaRechazoHTML,
                'generarTicketCajaHTML' : generarTicketCajaHTML,
                'generarEtiquetaTicketParcialHTML': generarEtiquetaTicketParcialHTML,
                'generarIdentificacionPalletHTML': generarIdentificacionPalletHTML,
                'GenerarMarbetes': GenerarMarbetes,
                'EtiquetaCoope': EtiquetaCoope,
                'EtiquetaIlusion': EtiquetaIlusion,
                'EtiquetaSantory': EtiquetaSantory,
                'EtiquetaSasha': EtiquetaSasha,
                'EtiquetaSuburbia': EtiquetaSuburbia,
                'EtiquetaSuburbiaEntrega': EtiquetaSuburbiaEntrega,
                'EtiquetaPredistribucionSasha': EtiquetaPredistribucionSasha,
                'EtiquetaPrePackSantory': EtiquetaPrePackSantory,
                'EtiquetaFrogs': EtiquetaFrogs,
                'EtiquetaContenedor': EtiquetaContenedor,
                'EtiquetaPallets': EtiquetaPallets,
                'EtiquetaIdentificacionPT':EtiquetaIdentificacionPT,
                'EtiquetaMiscelaneos':EtiquetaMiscelaneos,
                'EtiquetaIdentificacionMateria': EtiquetaIdentificacionMateria,
                'EtiquetaIdentificacionMateriales': EtiquetaIdentificacionMateriales,
                // Agregar más funciones aquí según sea necesario
            };

            var funcion = funciones[nombreFuncion];
            if (!funcion) {
                log.error('generarEtiquetaHTML', 'Función no encontrada: ' + nombreFuncion);
                funcion = generarEtiquetaAprobacionHTML; // Función por defecto
            }

            return funcion(datos);
        } catch (e) {
            log.error('generarEtiquetaHTML', 'Error: ' + e.toString());
            throw e; // Propagar el error para que se vea claramente en logs y respuesta
        }
    }

    /**
     * Genera el PDF de la etiqueta de aprobación usando N/render
     */     
    function generarEtiquetaAprobacionHTML(datos) {

        var fecha = datos.fecha || '';
        var codigo = datos.codigo || '';
        var cantidad = datos.cantidad || '';
        var lote = datos.lote || '';
        var retenciones = datos.retenciones || '';
        var responsable = datos.responsable || '';
        var logoUrl = datos.logoUrl || '';
      
        var PINK = '#d10e40';
        var CUT  = '#666666';
      
        // Hoja grande (como tu ejemplo)
        var PAGE_W = '21.59cm'; // Letter
        var PAGE_H = '27.94cm';
      
        // Etiqueta real
        var LABEL_W = '8.50cm';
        var LABEL_H = '6.00cm';
      
        // Largo marcas
        var CUT_LEN_V = '1.70cm';
        var CUT_LEN_H = '1.70cm';
      
        // ✅ separación de marcas respecto a la etiqueta (aquí +0.5cm)
        var CUT_OFFSET = '1.70cm'; // antes 1.20cm
        var CUT_LINE = '0.40cm';

        var FONDO = 'https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=62716&c=11081497_SB1&h=aZV0iJ14QUg1SZ_C1DX-SAJFDB_Ggdwgv3GLYllQv11cj5UA';
        FONDO = xmlEscape(FONDO);
        logoUrl = '';

        return `<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
      <pdf>
      <head>
        <style type="text/css">
          @page { size: ${PAGE_W} ${PAGE_H}; margin: 0; }
          body { margin: 0; padding: 0; font-family: Helvetica; }
          table { border-collapse: collapse; }
        </style>
      </head>
      
      <body>
      
      <table width="100%" height="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td align="center" valign="middle">
      
            <!-- CONTENEDOR: TOP marcas + (LEFT marcas + ETIQUETA + RIGHT marcas) + BOTTOM marcas -->
            <table cellspacing="0" cellpadding="0">
      
              <!-- TOP marcas (verticales) -->
              <tr>
                <td colspan="3" align="center" style="height:${CUT_OFFSET};">
                  <table width="${LABEL_W}" cellspacing="0" cellpadding="0">
                    <tr>
                      <td align="left">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="height:${CUT_LEN_V}; margin-bottom:${CUT_LINE}; border-left:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                      <td align="right">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="height:${CUT_LEN_V}; margin-bottom:${CUT_LINE}; border-right:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
      
              <!-- MID: left marks + etiqueta + right marks -->
              <tr>
      
                <!-- LEFT marcas (horizontales) -->
                <td style="width:${CUT_OFFSET};" valign="middle" align="right">
                  <table cellspacing="0" cellpadding="0" style="height:${LABEL_H};">
                    <tr>
                      <td valign="top">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="width:${CUT_LEN_H}; margin-right:${CUT_LINE}; border-top:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td valign="bottom">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="width:${CUT_LEN_H}; margin-right:${CUT_LINE}; border-bottom:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
      
                <!-- ETIQUETA -->
                <td style="width:${LABEL_W}; height:${LABEL_H};" align="center" valign="top">
      
                  <table cellspacing="0" cellpadding="0"
                         style="width:${LABEL_W}; height:${LABEL_H}; background-image:url('${FONDO}'); background-repeat:no-repeat; background-size:100% 100%;">
                    <tr>
                      <td style="padding:0.25cm;">
      
                        <!-- CAMPOS -->
                        <table width="95%" align="center" cellspacing="0" cellpadding="0" style="margin-top:2.15cm; font-size:8px;">
    
                        <!-- FECHA -->
                        <tr>
                            <td width="18%" height="0.36cm" bgcolor="${PINK}" align="center" valign="middle" style="color:#fff; font-weight:bold;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;"></td>
                                </tr>
                            </table>
                            </td>
                            <td width="32%" height="0.36cm" align="left" valign="middle" >
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                   <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">${fecha}</td>
                                </tr>
                            </table>
                            </td>
                            <td width="4%">&nbsp;</td>
                            <td width="18%">&nbsp;</td>
                            <td width="28%">&nbsp;</td>
                        </tr>
                        <tr><td colspan="5" style="height:0.20cm; font-size:1px;">&nbsp;</td></tr>
    
                        <!-- CÓDIGO + LOTE -->
                        <tr>
                            <td height="0.36cm" bgcolor="${PINK}" align="center" valign="middle" style="color:#fff; font-weight:bold;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                    
                                </td>
                                </tr>
                            </table>
                            </td>
                            <td height="0.36cm" align="left" valign="middle" >
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                    ${codigo}
                                </td>
                                </tr>
                            </table>
                            </td>
                            <td>&nbsp;</td>
                            <td height="0.36cm" bgcolor="${PINK}" align="center" valign="middle" style="color:#fff; font-weight:bold;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                
                                </td>
                                </tr>
                            </table>
                            </td>
                            <td height="0.36cm" align="left" valign="middle" style="margin-right:0.40cm;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                    ${lote}
                                </td>
                                </tr>
                            </table>
    
                            </td>
                        </tr>
                        <tr><td colspan="5" style="height:0.20cm; font-size:1px;">&nbsp;</td></tr>
    
                        <!-- CANTIDAD + RETENCIONES -->
                        <tr>
                            <td height="0.36cm" bgcolor="${PINK}" align="center" valign="middle" style="color:#fff; font-weight:bold;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                    
                                </td>
                                </tr>
                            </table>
                            </td>
                            <td height="0.36cm" align="left" valign="middle">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.08cm 0.12cm;">
                                    ${cantidad}
                                </td>
                                </tr>
                            </table>
    
                            </td>
    
                            <td>&nbsp;</td>
    
                            <td height="0.36cm" bgcolor="${PINK}" align="center" valign="middle" style="color:#fff; font-weight:bold;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                    
                                </td>
                                </tr>
                            </table>
                            </td>
    
                            <td height="0.36cm" align="left" valign="middle" style="margin-right:0.20cm;">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <td align="center" valign="middle" style="padding:0.16cm 0.12cm;">
                                    ${retenciones}
                                </td>
                                </tr>
                            </table>
                            </td>
                        </tr>
                        </table>
    
      
                        <!-- ESPACIO: empuja el footer al borde inferior sin mover todo -->
                        <table width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                            <!-- Ajusta este alto si necesitas 1-2mm arriba/abajo -->
                            <td style="height:1.32cm; font-size:1px;">&nbsp;</td>
                        </tr>
                        </table>

                        <!-- RESPONSABLE (ARRIBA de la línea) -->
                        <table width="100%" cellspacing="0" cellpadding="0" style="font-size:11px;">
                        <tr>
                            <td align="left" valign="bottom" style="padding-left:0.02cm; margin-left:0.80cm; ">
                            ${responsable}
                            </td>
                        </tr>
                        </table>
      
                      </td>
                    </tr>
                  </table>
      
                </td>
      
                <!-- RIGHT marcas (horizontales) -->
                <td style="width:${CUT_OFFSET};" valign="middle" align="left">
                  <table cellspacing="0" cellpadding="0" style="height:${LABEL_H};">
                    <tr>
                      <td valign="top">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="width:${CUT_LEN_H}; margin-left:${CUT_LINE}; border-top:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td valign="bottom">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="width:${CUT_LEN_H}; margin-left:${CUT_LINE}; border-bottom:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
      
              </tr>
      
              <!-- BOTTOM marcas (verticales) -->
              <tr>
                <td colspan="3" align="center" style="height:${CUT_OFFSET};">
                  <table width="${LABEL_W}" cellspacing="0" cellpadding="0">
                    <tr>
                      <td align="left">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="height:${CUT_LEN_V};  margin-top:${CUT_LINE}; border-left:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                      <td align="right">
                        <table cellspacing="0" cellpadding="0">
                          <tr><td style="height:${CUT_LEN_V}; margin-top:${CUT_LINE}; border-right:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
      
            </table>
      
          </td>
        </tr>
      </table>
      
      </body>
      </pdf>`;
    }

    /**
     * Genera el PDF de la etiqueta de aprobación usando N/render
     */
    function generarEtiquetaRechazoHTML(datos) {

        // Hoja grande (como tu ejemplo)
        var PAGE_W = '21.59cm'; // Letter
        var PAGE_H = '27.94cm';

        return `<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
        <pdf>
        <head>
        <style type="text/css">
            @page { size: ${PAGE_W} ${PAGE_H}; margin: 0; }
            body { margin: 0; padding: 0; font-family: Helvetica; }
            table { border-collapse: collapse; }
        </style>
        </head>
        
        <body>
            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                <tr>
                    ${etiqueta_rechazo(datos)}
                </tr>
                <tr>
                    <td style="height:0.01cm;">&nbsp;</td>
                </tr>
                <tr>
                    ${etiqueta_rechazo(datos)}
                </tr>
            </table>
        </body>
        </pdf>`;
    }

    function etiqueta_rechazo(datos)
    {

        var folio = datos.folio || '';
        var fecha = datos.fecha || '';
        var codigo = datos.codigo || '';
        var descripcion = datos.descripcion || '';
        var proveedor = datos.proveedor || '';
        var recepcion = datos.recepcion || '';
        var lote = datos.lote || '';
        var cantidadRechazada = datos.cantidadRechazada || '';
        var comentarios = datos.comentarios || '';
        
        var PINK = '#d10e40';
        var CUT  = '#666666';
        
        // Hoja grande (como tu ejemplo)
        var PAGE_W = '21.59cm'; // Letter
        var PAGE_H = '27.94cm';
        
        // Etiqueta real
        var LABEL_W = '10.20cm';
        var LABEL_H = '7.60cm';
        
        // Largo marcas
        var CUT_LEN_V = '1.70cm';
        var CUT_LEN_H = '1.70cm';
        
        // ✅ separación de marcas respecto a la etiqueta (aquí +0.5cm)
        var CUT_OFFSET = '1.70cm'; // antes 1.20cm
        var CUT_LINE = '0.40cm';

        var FONDO = 'https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=62717&c=11081497_SB1&h=lXXj1gqsnptAFT1k8SBJGQb9PKXvy4L_52FI5XuVPEw-JWjh';
        var FONDO = xmlEscape(FONDO);

        return `
            <td align="center" valign="middle">
        
            <!-- CONTENEDOR: TOP marcas + (LEFT marcas + ETIQUETA + RIGHT marcas) + BOTTOM marcas -->
            <table cellspacing="0" cellpadding="0">
        
                <!-- TOP marcas (verticales) -->
                <tr>
                <td colspan="3" align="center" style="height:${CUT_OFFSET};">
                    <table width="${LABEL_W}" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="left">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="height:${CUT_LEN_V}; margin-bottom:${CUT_LINE}; border-left:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                        <td align="right">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="height:${CUT_LEN_V}; margin-bottom:${CUT_LINE}; border-right:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                    </tr>
                    </table>
                </td>
                </tr>
        
                <!-- MID: left marks + etiqueta + right marks -->
                <tr>
        
                <!-- LEFT marcas (horizontales) -->
                <td style="width:${CUT_OFFSET};" valign="middle" align="right">
                    <table cellspacing="0" cellpadding="0" style="height:${LABEL_H};">
                    <tr>
                        <td valign="top">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="width:${CUT_LEN_H}; margin-right:${CUT_LINE}; border-top:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                    </tr>
                    <tr>
                        <td valign="bottom">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="width:${CUT_LEN_H}; margin-right:${CUT_LINE}; border-bottom:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                    </tr>
                    </table>
                </td>
        
                <!-- ETIQUETA -->
                <td style="width:${LABEL_W}; height:${LABEL_H};" align="center" valign="top">
        
                    <table cellspacing="0" cellpadding="0" 
                            style=" width:${LABEL_W}; height:${LABEL_H}; overflow:hidden; background-image:url('${FONDO}'); background-repeat:no-repeat; background-size:100% 100%;">
                    <tr>
                        <td style="padding:0.25cm;">
        
                        <!-- CAMPOS (GRID FIJO EN CM PARA NO MOVER NADA) -->
                        <table cellspacing="0" cellpadding="0"
                            style="width:9.70cm; margin-left:0.25cm; margin-top:0.45cm; font-size:8px; table-layout:fixed;">
                        <colgroup>
                            <!-- 5 columnas: label izq, campo izq, gap, label der, campo der -->
                            <col style="width:1.70cm;" />
                            <col style="width:2.90cm;" />
                            <col style="width:0.45cm;" />
                            <col style="width:1.70cm;" />
                            <col style="width:2.95cm;" />
                        </colgroup>

                        <!-- FILA 0: SOLO FOLIO DE PNC (arriba, ya te cae bien) -->
                        <tr>
                            <td colspan="4" style="height:0.40cm;">&nbsp;</td>
                            <td style="height:0.40cm;" valign="middle">
                                <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                    <!-- offset: ajusta este ancho -->
                                    <td align="center" valign="middle">${folio}</td>
                                    <td style="width:2.25cm;">&nbsp;</td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- BAJADA hasta la sección de campos (ajusta si 1-2mm) -->
                        <tr><td colspan="5" style="height:1.10cm; font-size:1px;">&nbsp;</td></tr>

                        <!-- FILA 1: FECHA (izq) + CÓDIGO (der) -->
                        <tr>
                            <td style="height:0.42cm;">&nbsp;</td>
                            <td style="height:0.42cm;" align="center" valign="middle">${fecha}</td>
                            <td>&nbsp;</td>
                            <td style="height:0.42cm;">&nbsp;</td>
                            <td height="0.36cm" align="left" valign="middle">
                                <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                    <!-- TEXTO -->
                                    <td align="left" valign="middle">
                                        ${codigo}
                                    </td>

                                    <!-- ESPACIADOR A LA DERECHA: empuja el texto a la IZQUIERDA -->
                                    <td style="width:0.30cm;">&nbsp;</td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <tr><td colspan="5" style="height:0.18cm; font-size:1px;">&nbsp;</td></tr>

                        <!-- FILA 2: DESCRIPCIÓN (barra larga) -->
                        <tr>
                        <td height="0.36cm">&nbsp;</td>
                        <td colspan="4" height="0.36cm" valign="middle">
                            <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <!-- mover 0.10cm a la derecha (opcional) -->
                                <td style="width:0.10cm;">&nbsp;</td>

                                <!-- texto -->
                                <td align="left" valign="middle">
                                ${descripcion}
                                </td>

                                <!-- opcional: spacer derecho para que no pegue al borde -->
                                <td style="width:0.10cm;">&nbsp;</td>
                            </tr>
                            </table>
                        </td>
                        </tr>
                        <tr><td colspan="5" style="height:0.18cm; font-size:1px;">&nbsp;</td></tr>

                        <!-- FILA 3: PROVEEDOR (barra larga) -->
                        <tr>
                            <td height="0.36cm">&nbsp;</td>
                            <td colspan="4" height="0.36cm" valign="middle">
                                <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                    <!-- mover 0.10cm a la derecha (opcional) -->
                                    <td style="width:0.10cm;">&nbsp;</td>

                                    <!-- texto -->
                                    <td align="left" valign="middle">
                                    ${proveedor}
                                    </td>

                                    <!-- opcional: spacer derecho para que no pegue al borde -->
                                    <td style="width:0.10cm;">&nbsp;</td>
                                </tr>
                                </table>
                            </td>
                        </tr>
                        <tr><td colspan="5" style="height:0.10cm; font-size:1px;">&nbsp;</td></tr>

                        <!-- FILA 4: RECEPCIÓN (izq) + LOTE (der) -->
                        <tr>
                            <td style="height:0.42cm;">&nbsp;</td>
                            <!-- RECEPCIÓN -->
                            <td style="height:0.42cm;" valign="middle">
                                <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                    <!-- quitamos espacio izquierdo para mover a la izquierda -->
                                    <td style="width:0.35cm;">&nbsp;</td>
                                    <td align="left" valign="middle">
                                    ${recepcion}
                                    </td>
                                    
                                </tr>
                                </table>
                            </td>
                            <td>&nbsp;</td>
                            <td style="height:0.42cm;">&nbsp;</td>
                            <!-- LOTE -->
                            <td style="height:0.42cm;" valign="middle">
                                <table width="100%" height="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                    <!-- quitamos espacio izquierdo para mover a la izquierda -->
                                    <td align="center" valign="middle">
                                    ${lote}
                                    </td>
                                    <td style="width:0.50cm;">&nbsp;</td>
                                </tr>
                                </table>
                            </td>
                        </tr>
                        <tr><td colspan="5" style="height:0.10cm; font-size:1px;">&nbsp;</td></tr>

                        <!-- FILA 5: CANTIDAD RECHAZADA (izq) -->
                        <tr>
                            <td style="height:0.42cm;">&nbsp;</td>
                            <td style="height:0.42cm;" align="center" valign="middle">${cantidadRechazada}</td>
                            <td>&nbsp;</td>
                            <td>&nbsp;</td>
                            <td>&nbsp;</td>
                        </tr>

                        <!-- BAJADA hasta "CONCEPTO DE RECHAZO" (caja grande) -->
                        <tr><td colspan="5" style="height:0.55cm; font-size:1px;">&nbsp;</td></tr>

                        <!-- COMENTARIOS / CONCEPTO (caja grande, alineado a la izquierda como en formato) -->
                        <tr>
                            <td colspan="5" style="height:1.60cm;" valign="top">
                            <table width="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                <!-- sangría para que caiga dentro del recuadro -->
                                <td style="padding-left:0.35cm; padding-right:0.20cm; font-size:9px; line-height:10px;">
                                    ${comentarios}
                                </td>
                                </tr>
                            </table>
                            </td>
                        </tr>
                        </table>

    

        
                        </td>
                    </tr>
                    </table>
        
                </td>
        
                <!-- RIGHT marcas (horizontales) -->
                <td style="width:${CUT_OFFSET};" valign="middle" align="left">
                    <table cellspacing="0" cellpadding="0" style="height:${LABEL_H};">
                    <tr>
                        <td valign="top">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="width:${CUT_LEN_H}; margin-left:${CUT_LINE}; border-top:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                    </tr>
                    <tr>
                        <td valign="bottom">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="width:${CUT_LEN_H}; margin-left:${CUT_LINE}; border-bottom:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                    </tr>
                    </table>
                </td>
        
                </tr>
        
                <!-- BOTTOM marcas (verticales) -->
                <tr>
                <td colspan="3" align="center" style="height:${CUT_OFFSET};">
                    <table width="${LABEL_W}" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="left">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="height:${CUT_LEN_V};  margin-top:${CUT_LINE}; border-left:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                        <td align="right">
                        <table cellspacing="0" cellpadding="0">
                            <tr><td style="height:${CUT_LEN_V}; margin-top:${CUT_LINE}; border-right:1px solid ${CUT}; font-size:1px;">&nbsp;</td></tr>
                        </table>
                        </td>
                    </tr>
                    </table>
                </td>
                </tr>
        
            </table>
            </td>
        `;
    }

    /**
     * Ticket Caja (PRUEBA) - PDF muy visible para validar render/zoom
     */
    function generarTicketCajaHTML(datos) {
        try {
          //log.error('generarTicketCajaHTML - pedidoVentas', datos.pedidoVentas);
          var pedidoVentas = xmlEscape((datos.pedidoVentas || '308034').toString());
          var tipoEnvio    = xmlEscape((datos.tipoEnvio || 'Terrestre').toString());
          var cliente      = xmlEscape((datos.cliente || 'Cliente de Prueba').toString());
          
          var internalId   = datos.pedidoVentas;
          var filaDirCaja  = busquedasEtiquetas.buscarDireccionEnvioPorTransaccionTicket(internalId);
          var direccionRaw = filaDirCaja
              ? busquedasEtiquetas.construirDireccionRawTicketParcial(filaDirCaja)
              : '';

          if (!direccionRaw && datos.direccion) {
            direccionRaw = busquedasEtiquetas.formatearTextoDireccionTicket(String(datos.direccion).trim());
          }

          //log.error('generarTicketCajaHTML - direccionRaw', direccionRaw);

          var caja         = xmlEscape((datos.caja || '791').toString());
          var estacion     = xmlEscape((datos.estacion || 'ES6').toString());
          var peso         = xmlEscape((datos.peso || '1234').toString());
          var codigo       = xmlEscape((datos.codigo || '00863').toString());
          var pesoreal       = xmlEscape((datos.pesoreal || '12.85').toString());
      
          codigo = datos.cliente.split(' ')[0];
          var corporacionraw = xmlEscape((datos.corporacion || '').toString());
          corporacionraw = '';
          //corporacionraw += datos.cliente.split(' ')[0];
          corporacionraw+= '\n';
          corporacionraw += ' ' + datos.cliente.split(' ')[1];
          corporacionraw+= '\n';
          var ciudadCorp = (filaDirCaja && filaDirCaja.city != null && String(filaDirCaja.city).trim() !== '')
              ? String(filaDirCaja.city).trim()
              : ' ';
          var paisCorp = (filaDirCaja && filaDirCaja.pais != null && String(filaDirCaja.pais).trim() !== '')
              ? String(filaDirCaja.pais).trim()
              : ' ';
          corporacionraw += ciudadCorp + ', ' + paisCorp;

          //corporacionraw += 'Corporacion Zermat S.A. de C.V.';
          //corporacionraw += '\nSan Jose, Costa Rica';
          corporacionraw = corporacionraw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          var corporacion = xmlEscape(corporacionraw).replace(/\n/g, '<br/>');  
    
          direccionRaw = direccionRaw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          var direccion = xmlEscape(direccionRaw).replace(/\n/g, '<br/>');
      
          // Tamaño real del ticket (más estable en BFO con mm)
          var PAGE_W = '62mm';
          var PAGE_H = '130mm';
      
          return `<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
      <pdf>
      <head>
        <style type="text/css">
          @page {
            size: ${PAGE_W} ${PAGE_H};
            margin: 0mm;
          }
      
          body {
            margin: 0mm;
            padding: 0mm;
            font-family: Helvetica;
            width: ${PAGE_W};
            height: ${PAGE_H};
          }
          
          table {
            margin: 0mm;
            padding: 0mm;
            border-spacing: 0mm;
            border-collapse: collapse;
          }

          .noSpread {
            text-align: left !important;
            letter-spacing: 0pt !important;
            word-spacing: 0pt !important;
            white-space: normal !important;
          }
        </style>
      </head>
      
      <body size="62mm 130mm" margin="0mm" padding="0mm">
        <table style="width:${PAGE_W};height:${PAGE_H};margin:0;padding:0;border-spacing:0;" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="top" width="100%" style="padding:0;">
               <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                    <td style="height: 1.6cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="center" style="text-align: center; font-size: 6pt; font-weight: bold; line-height: 10pt; width: 100%;">SURTIDO PEDIDOS INTERNACIONALES</td>
                </tr>
                <tr>
                    <td style="height: 0.40cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; text-align: center; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">TICKET DE CAJA</td>
                </tr>
    
                <tr>
                    <td style="height: 0.30cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 2pt;">
                                Pedido ventas:
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 16pt; 
                                        font-weight: bold; 
                                        line-height: 16pt;
                                        margin-left: -2mm;">
                                ${pedidoVentas}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.05cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 3pt;">
                                Tipo Envio :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 10pt; 
                                        font-weight: bold; 
                                        line-height: 16pt;
                                        margin-left: -3mm;">
                                ${tipoEnvio}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.01cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 2.7pt;">
                                Nombre Cliente :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 7pt; 
                                        font-weight: bold; 
                                        line-height: 16pt;
                                        margin-left: 0mm;">
                                ${cliente}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.01cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 4pt;">
                                Dirección entrega :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 6.5pt; 
                                        font-weight: bold; 
                                        line-height: 6pt;
                                        margin-left: 1.5mm;">
                                ${direccion}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.40cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="center"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 16pt; 
                                        margin-left: 14mm;
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        ">
                                Caja :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 16pt; 
                                        font-weight: bold;
                                        margin-left: 2mm;">
                                ${caja}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.20cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 3pt;">
                                Estación :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 12pt; 
                                        font-weight: bold; 
                                        line-height: 16pt;
                                        margin-left: -7mm;">
                                ${estacion}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.01cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 3pt;">
                                Peso teórico :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 16pt;
                                        margin-left: -3mm;">
                                ${peso}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.05cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 30%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 3pt;">
                                Peso real :
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 70%; 
                                        font-size: 18pt; 
                                        font-weight: bold; 
                                        line-height: 16pt;
                                        margin-left: -7mm;">
                                ${pesoreal}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.40cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 15%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 10pt; 
                                        white-space: nowrap;
                                        margin-top: 4pt;">
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 85%; 
                                        font-size: 15pt; 
                                        font-weight: bold; 
                                        line-height: 8pt;
                                        margin-left: 0mm;">
                                ${codigo}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
                <tr>
                    <td style="height: 0.01cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" style=" margin-left: 0.65cm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                        <table width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                                <td align="left"
                                    valign="top"
                                    style="width: 25%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 13pt; 
                                        white-space: nowrap;
                                        margin-top: 4pt;">
                                </td>
    
                                <td align="left"
                                    valign="top" class="noSpread"
                                    style="width: 60%; 
                                        font-size: 15pt; 
                                        font-weight: bold; 
                                        line-height: 13pt;
                                        margin-left: 1mm;">
                                ${corporacion}
                                </td>
    
                                <td align="left"
                                    valign="top"
                                    style="width: 15%; 
                                        font-size: 6pt; 
                                        font-weight: bold; 
                                        line-height: 13pt; 
                                        white-space: nowrap;
                                        margin-top: 4pt;">
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
    
    
               </table>
            </td>
          </tr>
    
    
        
    
    
        </table>
      </body>
      </pdf>`;
        } catch (e) {
          log.error('generarTicketCajaHTML', 'Error: ' + e.toString());
          throw e;
        }
    }
    
    function generarEtiquetaTicketParcialHTML(datos) {
        try {
          var pedidoVentas = xmlEscape((datos.pedidoVentas || '308034').toString());
          var cliente      = xmlEscape((datos.cliente || 'Cliente de Prueba').toString());
          var operador     = xmlEscape((datos.operador || 'Operador de Prueba').toString());
          var internalId = datos.internalId || datos.id;
          var filaDir = internalId ? busquedasEtiquetas.buscarDireccionEnvioPorTransaccion(internalId) : null;
          var direccionRaw = filaDir
              ? busquedasEtiquetas.construirDireccionRawTicketParcial(filaDir)
              : '';
          if (!direccionRaw && datos.direccion) {
            direccionRaw = busquedasEtiquetas.formatearTextoDireccionTicket(String(datos.direccion).trim());
          }
          var fecha        = xmlEscape((datos.fecha || '22/05/2026 09:30 AM').toString());

          direccionRaw = direccionRaw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          var direccion = xmlEscape(direccionRaw).replace(/\n/g, '<br/>');
      
          // ----------------- ITEMS (para medir alto) -----------------
          // Si te llegan items reales, úsalos. Si no, cae a demo.
          var items = Array.isArray(datos.items) ? datos.items : [
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' }
          ];
      
          // ----------------- TAMAÑO: ancho fijo, alto dinámico -----------------
          var PAGE_W = '62mm';
      
          // Calibración para TU HTML actual (con tus spacers en cm + fonts)
          // Si aún sobra, baja BASE_MM (ej 110 -> 105) o ROW_MM (ej 4.8 -> 4.5)
          var BASE_MM = 90;   // todo lo de arriba + títulos + dirección + "pedido" + "total piezas" + encabezados + footer
          var ROW_MM  = 3.0;   // alto por renglón de item (font 5pt)
          var EXTRA_MM = 8;    // colchón mínimo
      
          var pageHnum = Math.ceil(BASE_MM + (items.length * ROW_MM) + EXTRA_MM);
          if (pageHnum < 90) pageHnum = 90;     // mínimo para que no corte cuando dirección crezca
          //if (pageHnum > 500) pageHnum = 500;
      
          var PAGE_H = pageHnum + 'mm';

          // Total de piezas = suma de las cantidades de la tabla de items
          var totalPiezas = 0;
          try {
            totalPiezas = items.reduce(function (acum, it) {
              var n = parseFloat(it.cant || 0);
              return acum + (isNaN(n) ? 0 : n);
            }, 0);
          } catch (e) {
            totalPiezas = 0;
          }
      
          return `<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
      <pdf>
      <head>
        <style type="text/css">
          @page { size: ${PAGE_W} ${PAGE_H}; margin: 0mm; }
      
          body {
            margin: 0mm;
            padding: 0mm;
            width: ${PAGE_W};
            font-family: Helvetica;
          }
      
          table {
            margin: 0mm;
            padding: 0mm;
            border-spacing: 0mm;
            border-collapse: collapse;
          }
        </style>
      </head>
      
      <body size="${PAGE_W} ${PAGE_H}" margin="0mm" padding="0mm">
        <table style="width:${PAGE_W}; margin:0; padding:0; border-spacing:0;" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="top" width="100%" style="padding:0;">
              <table width="100%" cellspacing="0" cellpadding="0">
      
                <tr>
                  <td style="height: 1.6cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
      
                <tr>
                  <td align="center" style="text-align: center; font-size: 6pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    SURTIDO PEDIDOS INTERNACIONALES
                  </td>
                </tr>
      
                <tr>
                  <td style="height: 0.40cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; text-align: center; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    TICKET PARCIAL
                  </td>
                </tr>
      
                <tr>
                  <td style="height: 0.10cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    <table width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top"
                            style="width: 90%; font-size: 6pt; font-weight: bold; line-height: 10pt; white-space: nowrap; margin-top: 2pt;">
                          Zermat Internacional, S.A. de C.V.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    <table width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="width: 20%; font-size: 6pt; line-height: 10pt; white-space: nowrap; margin-top: 3pt;">
                          Fecha :
                        </td>
                        <td align="left" valign="top" style="width: 40%; font-size: 6pt; line-height: 16pt; margin-left: -3mm;">
                          ${fecha}
                        </td>
                        <td align="left" valign="top" style="width: 40%; font-size: 6pt; line-height: 10pt; white-space: nowrap; margin-top: 3pt;">
                          &nbsp;
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    <table width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="width: 30%; font-size: 6pt; font-weight: bold; line-height: 10pt; white-space: nowrap; margin-top: 2.7pt;">
                          Nombre Operador :
                        </td>
                        <td align="left" valign="top" style="width: 70%; font-size: 7pt; font-weight: bold; line-height: 16pt; margin-left: 0mm;">
                          ${operador}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    <table width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="width: 30%; font-size: 6pt; font-weight: bold; line-height: 10pt; white-space: nowrap; margin-top: 2.7pt;">
                          Nombre Cliente :
                        </td>
                        <td align="left" valign="top" style="width: 70%; font-size: 7pt; font-weight: bold; line-height: 16pt; margin-left: 0mm;">
                          ${cliente}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    <table width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="width: 30%; font-size: 6pt; font-weight: bold; line-height: 10pt; white-space: nowrap; margin-top: 4pt;">
                          Dirección entrega :
                        </td>
                        <td align="left" valign="top" style="width: 70%; font-size: 6pt; font-weight: bold; line-height: 6pt; margin-left: 1.5mm;">
                          ${direccion}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
      
                <tr>
                  <td style="height: 0.30cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; font-size: 5pt; font-weight: bold; line-height: 10pt; width: 100%;">
                    <table width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="width: 30%; font-size: 6pt; font-weight: bold; line-height: 10pt; white-space: nowrap; margin-top: 2pt;">
                          Pedido ventas:
                        </td>
                        <td align="left" valign="top" style="width: 70%; font-size: 16pt; font-weight: bold; line-height: 16pt; margin-left: -2mm;">
                          ${pedidoVentas}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
      
                <tr>
                  <td style="height: 0.40cm; font-size: 1px; line-height: 1px;">&nbsp;</td>
                </tr>
      
                <tr>
                  <td align="left" style="margin-left:6mm; width: 100%;">
                    <table width="90%" cellspacing="0" cellpadding="0" style="border-collapse: collapse;">
      
                      <tr>
                        <td colspan="5" style="font-size:6pt; font-weight:bold; padding-bottom:2pt;">
                          Total de piezas: ${totalPiezas}
                        </td>
                      </tr>
      
                      <tr style="border:1px solid #000;">
                        <td align="center" style="width:15%; vertical-align:middle; font-size:6pt; font-weight:bold; border-right:1px solid #000; border-left:1px solid #000;">Código</td>
                        <td align="center" style="width:45%; vertical-align:middle; font-size:6pt; font-weight:bold; border-right:1px solid #000;">Descripción</td>
                        <td align="center" style="width:10%; vertical-align:middle; font-size:6pt; font-weight:bold; border-right:1px solid #000; text-align:center;">Ubi</td>
                        <td align="center" style="width:15%; vertical-align:middle; font-size:6pt; font-weight:bold; border-right:1px solid #000; text-align:right;">Cant</td>
                        <td align="center" style="width:15%; vertical-align:middle; font-size:6pt; font-weight:bold; border-right:1px solid #000; text-align:center;">Udm</td>
                      </tr>
      
                      ${items.map(function(it){
                        return `
                        <tr style="border-bottom:1px solid #000; border-right:1px solid #000; border-left:1px solid #000;">
                          <td align="center" style="font-size:5pt; vertical-align:middle; border-right:1px solid #000; border-left:1px solid #000;">${xmlEscape((it.codigo||'').toString())}</td>
                          <td style="font-size:4pt; vertical-align:middle; border-right:1px solid #000;">${xmlEscape((it.descripcion||'').toString())}</td>
                          <td align="center" style="font-size:5pt; vertical-align:middle; text-align:center; border-right:1px solid #000;">${xmlEscape((it.ubi||'').toString())}</td>
                          <td align="center" style="font-size:5pt; vertical-align:middle; text-align:right; border-right:1px solid #000;">${xmlEscape((it.cant||'').toString())}</td>
                          <td align="center" style="font-size:5pt; vertical-align:middle; text-align:center; border-right:1px solid #000; ">${xmlEscape((it.udm||'').toString())}</td>
                        </tr>`;
                      }).join('')}
      
                      <tr>
                        <td colspan="5" style="font-size:6pt; text-align:right; padding-top:2pt;">
                          rows(s) 1 - ${items.length} of ${items.length}
                        </td>
                      </tr>
      
                    </table>
                  </td>
                </tr>
      
                <!-- NO metas más spacers aquí abajo; solo 2mm para que no corte -->
                <tr><td style="height:2mm; font-size:1px; line-height:1px;">&nbsp;</td></tr>
      
              </table>
            </td>
          </tr>
        </table>
      </body>
      </pdf>`;
        } catch (e) {
          log.error('generarEtiquetaTicketParcialHTML', 'Error: ' + e.toString());
          throw e;
        }
    }

    function generarEtiquetaTicketParcialHTML_bl(datos) {
        try 
        {
          var pedidoVentas = xmlEscape((datos.pedidoVentas || '308034').toString());
          var cliente      = xmlEscape((datos.cliente || 'Cliente de Prueba').toString());
          var operador     = xmlEscape((datos.operador || 'Operador de Prueba').toString());
          var fecha        = xmlEscape((datos.fecha || '22/05/2026 09:30 AM').toString());
      
          var direccionRaw = (datos.direccion || '').toString();
          direccionRaw += 'Corporacion Zermat S.A. de C.V.';
          direccionRaw += '\nSan Jose Numero Exterior Torre 4';
          direccionRaw += '\nNumero Interior Piso 4 Oficina 401';
          direccionRaw += '\nPiso 2-230 233/24';
          direccionRaw += '\nColonia Centro Ejecutivo';
          direccionRaw += '\nSabana';
          direccionRaw += '\nSan Jose, Costa Rica';
          direccionRaw = direccionRaw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          var direccion = xmlEscape(direccionRaw).replace(/\n/g, '<br/>');
      
          // ITEMS reales
          if (!Array.isArray(datos.items)) {
            datos.items = [];
          }
          datos.items.push(
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' },
            { codigo: '42740', descripcion: 'FR DAMA ADORERD 50ML', ubi: '600', cant: '51', udm: 'Pza' }
            );
          var items = Array.isArray(datos.items) ? datos.items : [];
      
          // ---------- rows HTML (AQUÍ sí corre JS) ----------
          var itemRows = items.map(function(it){
            var c  = xmlEscape((it.codigo || '').toString());
            var d  = xmlEscape((it.descripcion || '').toString());
            var u  = xmlEscape((it.ubi || '').toString());
            var ca = xmlEscape((it.cant || '').toString());
            var ud = xmlEscape((it.udm || '').toString());
      
            return ''
              + '<tr style="border-bottom:1px solid #000; border-right:1px solid #000; border-left:1px solid #000;">'
              + '  <td style="font-size:5pt; border-right:1px solid #000; border-left:1px solid #000;">' + c  + '</td>'
              + '  <td style="font-size:5pt; border-right:1px solid #000;">' + d  + '</td>'
              + '  <td style="font-size:5pt; text-align:center; border-right:1px solid #000;">' + u  + '</td>'
              + '  <td style="font-size:5pt; text-align:right; border-right:1px solid #000;">' + ca + '</td>'
              + '  <td style="font-size:5pt; text-align:center; border-right:1px solid #000;">' + ud + '</td>'
              + '</tr>';
          }).join('');
      
          // si no hay items, al menos una fila vacía para que no “truene” visualmente
          if (!itemRows) {
            itemRows = ''
              + '<tr style="border-bottom:1px solid #000; border-right:1px solid #000; border-left:1px solid #000;">'
              + '  <td colspan="5" style="font-size:6pt; padding:2pt;">&nbsp;</td>'
              + '</tr>';
          }
      
          // ---------- Alto dinámico ----------
          var PAGE_W = '62mm';
      
          // ajusta estos 3 si quieres finísimo
          var BASE_MM  = 80;   // todo lo de arriba + encabezados + footer
          var ROW_MM   = 3.0;  // alto por renglón de item
          var EXTRA_MM = 5;    // colchón
      
          var pageHnum = Math.ceil(BASE_MM + (items.length * ROW_MM) + EXTRA_MM);
          if (pageHnum < 80) pageHnum = 80; // mínimo
          var PAGE_H = pageHnum + 'mm';
      
          // ---------- Template ----------
          var tpl = loadTemplate(62723); // tu file cabinet
          var html = applyTemplate(tpl, {
            PAGE_W: PAGE_W,
            PAGE_H: PAGE_H,
            pedidoVentas: pedidoVentas,
            cliente: cliente,
            operador: operador,
            fecha: fecha,
            direccion: direccion,
            TOTAL_PIEZAS: xmlEscape((datos.totalPiezas || items.length || 0).toString()),
            ITEMS_LEN: (items.length || 0),
            ITEM_ROWS: itemRows
          });
          return html;
        } 
        catch (e) 
        {
          log.error('generarEtiquetaTicketParcialHTML', 'Error: ' + e.toString());
          throw e;
        }
    }

    function generarIdentificacionPalletHTML(datos) {
        try 
        {
            // Datos (ajusta defaults a tu gusto)
            var pedido   = xmlEscape((datos.pedido || datos.pedidoVentas || "").toString());
            var pallet   = xmlEscape((datos.pallet || "").toString());
            var pais     = xmlEscape((datos.pais || "").toString());
            var noCajas  = xmlEscape((datos.noCajas || datos.cajas || "").toString());
            var pesoKg   = xmlEscape((datos.pesoKg || datos.peso || "").toString());
        
            // Si quieres logo, en BFO normalmente se usa un file cabinet / URL accesible
            // Pon aquí tu URL/archivo si aplica:
            var logoUrl = (datos.logoUrl || "").toString(); // ej: "https://....png"
        
            // Carta
            var PAGE_W = "8.5in";
            var PAGE_H = "11in";
      
            return `<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">
            <pdf>
            <head>
                <style type="text/css">
                @page {
                    size: ${PAGE_W} ${PAGE_H};
                    margin: 0.35in;
                }
            
                body {
                    font-family: Helvetica;
                    margin: 0;
                    padding: 0;
                }
            
                table { border-collapse: collapse; border-spacing: 0; width: 100%; }
            
                .outer {
                    border: 2pt solid #000;
                    height: 100%;
                }
            
                .pad { padding: 10pt; }
            
                .topRow td { vertical-align: middle; }
            
                .logoBox {
                    width: 30%;
                    padding: 6pt 8pt;
                }
            
                .titleBox {
                    width: 70%;
                    padding: 6pt 8pt;
                }
            
                .titleBar {
                    border: 1pt solid #000;
                    background: #666;
                    color: #fff;
                    font-weight: bold;
                    text-align: center;
                    letter-spacing: 0;
                    font-size: 14pt;
                    padding: 6pt 0;
                }
            
                .miniNote {
                    font-size: 8pt;
                    text-align: right;
                    padding: 0 8pt 4pt 8pt;
                }
            
                .grid {
                    border-top: 2pt solid #000;
                }
            
                .cell {
                    border: 1pt solid #000;
                    padding: 0;
                }
            
                .label {
                    font-weight: 900;
                    font-size: 44pt;
                    padding: 18pt 14pt;
                    line-height: 1;
                    white-space: nowrap;
                    letter-spacing: 0;
                    word-spacing: 0;
                }
            
                .value {
                    font-weight: 700;
                    font-size: 34pt;
                    padding: 18pt 14pt;
                    line-height: 1.1;
                    letter-spacing: 0;
                    word-spacing: 0;
                }
            
                .bigArea {
                    height: 250pt; /* área grande del PAÍS */
                    vertical-align: top;
                }
            
                .midArea {
                    height: 95pt; /* pedido/pallet */
                    vertical-align: middle;
                }
            
                .bottomArea {
                    height: 95pt; /* no cajas/peso */
                    vertical-align: middle;
                }
            
                .smallLabel {
                    font-weight: 900;
                    font-size: 28pt;
                    padding: 14pt 14pt;
                    line-height: 1;
                    white-space: nowrap;
                    letter-spacing: 0;
                    word-spacing: 0;
                }
            
                .smallValue {
                    font-weight: 700;
                    font-size: 26pt;
                    padding: 14pt 14pt;
                    line-height: 1.1;
                    letter-spacing: 0;
                    word-spacing: 0;
                }
            
                .pesoRow {
                    position: relative;
                }
            
                .kg {
                    float: right;
                    font-weight: 900;
                    font-size: 26pt;
                    padding-top: 6pt;
                }
            
                /* Por si BFO intenta "distribuir" texto */
                .noSpread {
                    text-align: left !important;
                    letter-spacing: 0pt !important;
                    word-spacing: 0pt !important;
                    white-space: normal !important;
                }
                </style>
            </head>
            
            <body>
                <table class="outer">
                <tr>
                    <td class="pad">
                    <!-- HEADER -->
                    <table>
                        <tr class="topRow">
                        <td class="logoBox">
                            ${logoUrl ? `<img src="${xmlEscape(logoUrl)}" style="height:40pt;"/>` : `<span style="font-weight:bold;font-size:14pt;">Zermat</span>`}
                        </td>
                        <td class="titleBox">
                            <div class="titleBar">IDENTIFICACIÓN DE PALLET</div>
                            <div class="miniNote">EMBARQUES</div>
                        </td>
                        </tr>
                    </table>
            
                    <!-- CUERPO -->
                    <table class="grid">
                        <!-- PEDIDO -->
                        <tr>
                        <td class="cell midArea" style="width:40%;">
                            <div class="label">PEDIDO:</div>
                        </td>
                        <td class="cell midArea" style="width:60%;">
                            <div class="value noSpread">${pedido || "&nbsp;"}</div>
                        </td>
                        </tr>
            
                        <!-- PALLET -->
                        <tr>
                        <td class="cell midArea" style="width:40%;">
                            <div class="label">PALLET:</div>
                        </td>
                        <td class="cell midArea" style="width:60%;">
                            <div class="value noSpread">${pallet || "&nbsp;"}</div>
                        </td>
                        </tr>
            
                        <!-- PAÍS (área grande) -->
                        <tr>
                        <td class="cell bigArea" style="width:40%; vertical-align:top;">
                            <div class="label" style="padding-top:22pt;">PAÍS:</div>
                        </td>
                        <td class="cell bigArea" style="width:60%; vertical-align:top;">
                            <div class="value noSpread" style="padding-top:22pt;">${pais || "&nbsp;"}</div>
                        </td>
                        </tr>
            
                        <!-- NO DE CAJAS -->
                        <tr>
                        <td class="cell bottomArea" style="width:40%;">
                            <div class="smallLabel">No de Cajas:</div>
                        </td>
                        <td class="cell bottomArea" style="width:60%;">
                            <div class="smallValue noSpread">${noCajas || "&nbsp;"}</div>
                        </td>
                        </tr>
            
                        <!-- PESO -->
                        <tr>
                        <td class="cell bottomArea" style="width:40%;">
                            <div class="label" style="font-size:40pt;">PESO:</div>
                        </td>
                        <td class="cell bottomArea pesoRow" style="width:60%;">
                            <div class="smallValue noSpread" style="font-size:28pt;">
                            ${pesoKg || "&nbsp;"}
                            <span class="kg">kg</span>
                            </div>
                        </td>
                        </tr>
                    </table>
            
                    </td>
                </tr>
                </table>
            </body>
            </pdf>`;
        } 
        catch (e) 
        {
          log.error("generarIdentificacionPalletHTML", "Error: " + e.toString());
          throw e;
        }
    }
      
    /**
     * Genera un PDF para marbetes (etiqueta de inventario)
     * con un diseño similar a la imagen proporcionada.
     * 
     * Nota: esta función devuelve el HTML/PDF (BFO) listo para usarse
     * en render.create().templateContent.
     */
    function GenerarMarbetes(datos) {
        try 
        {
          // Helpers
          function safe(v){ return xmlEscape(((v ?? "") + "").trim()); }
      
          // Datos principales
          var fecha        = safe(datos.fecha || '');
          var folio        = safe(datos.folio || '0699' );
          var descripcion  = safe(datos.descripcion || datos.descripcionProducto || 'PAQ 10MTRS 1ML FR ADORED');
          var codigo       = safe(datos.codigo || '99051');
          var ubicacion    = safe(datos.ubicacion || 'R10-006-A');
          var lote         = safe(datos.lote || '231018/24A24');
          var equipo       = safe(datos.equipo || 'D');
          var cantidad     = safe(datos.cantidad || '51');
          var desglose     = safe(datos.desglose || '');
          var referencia   = safe(datos.referencia || datos.documento || 'FT-01-PGOPE.31');
      
          // Código de barras: valor sin escapar para el motor (solo escapamos para XML en el atributo)
          var barcodeValueRaw = ('99051').toString().trim();
          var barcodeValueAttr = barcodeValueRaw
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
          var barcodeHtml = barcodeValueAttr
            ? '<barcode codetype="code128" showtext="false" bar-width="0.8pt" bar-height="28pt" value="' + barcodeValueAttr + '"/>'
            : '&nbsp;';
      
          // ======= CONFIG DE IMPRESIÓN =======
          // Opción A (recomendada si imprimes etiqueta directa): el PDF mide EXACTO la etiqueta
          var SOLO_ETIQUETA = true; // <-- cámbialo a true si quieres PDF tamaño 10x7cm
      
          var LABEL_W = "10.0cm";
          var LABEL_H = "7.0cm";
      
          // Carta (para centrar en hoja)
          var PAGE_W = "21.59cm";
          var PAGE_H = "27.94cm";
      
          var pageSize = SOLO_ETIQUETA
            ? ('size: ' + LABEL_W + ' ' + LABEL_H + '; margin: 0;')
            : ('size: ' + PAGE_W + ' ' + PAGE_H + '; margin: 0;');
      
          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            '<pdf>' +
            '  <head>' +
            '    <style type="text/css">' +
            '      @page { ' + pageSize + ' }' +
            '      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }' +
            '      table { border-collapse: collapse; table-layout: fixed; }' +
            '    </style>' +
            '  </head>' +
            '  <body>' +      
            '    <table cellspacing="1" cellpadding="0" style=" padding-left: 1pt; padding-right: 1pt; padding-top: 1pt; padding-bottom: 1pt; width:' + LABEL_W + '; height:' + LABEL_H + '; border: 1pt solid #000; border-collapse: collapse; table-layout: fixed;  font-size: 8pt;">' +
            '      <tr style="border: 1pt solid #000; margin-top: 1pt;">' +
            '        <td align="center" style="width:33%; text-align: center; vertical-align: middle; border-left: 1pt; solid #000; border-right: 1pt solid #000; font-size: 10pt; font-weight: bold;">Zermat</td>' +
            '        <td align="center" style="width:33%; text-align: center; vertical-align: middle; border-right: 1pt solid #000; margin-left: 0.03cm;"><strong>Fecha:</strong> ' + fecha + '</td>' +
            '        <td align="center" style="width:33%; text-align: center; vertical-align: middle; border-right: 1pt solid #000; margin-left: 0.03cm;"><strong>Folio:</strong> ' + folio + '</td>' +
            '      </tr>' +
          

            '      <tr style="border: 1pt solid #000; margin-top: 2pt;">' +
            '       <td colspan="3" style="border-left: 1pt solid #000; vertical-align: middle; border-right: 1pt solid #000; font-size: 7pt; line-height: 10pt;">' +
            '       <table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; table-layout:fixed;">' +
            '           <tr>' +
            '               <td style="width:100%; vertical-align: middle; margin-left: 0.5cm;">' + (descripcion || '&nbsp;') + '</td>' +
            '          </tr>' +
            '        </table>' +
            '        </td>' +
            '      </tr>' +

            '      <tr style="border: 1pt solid #000; margin-top: 2pt;">' +
            '       <td colspan="3" style="border-left: 1pt solid #000; vertical-align: middle; border-right: 1pt solid #000; font-size: 7pt; line-height: 10pt;">' +
            '       <table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; table-layout:fixed;">' +
            '           <tr>' +
            '               <td style="width:50%; vertical-align: middle; margin-left: 0.5cm;"><strong>Código:</strong> ' + (codigo || '&nbsp;') + '</td>' +
            '               <td style="width:50%; vertical-align: middle;"><strong>Ubicación:</strong> ' + (ubicacion || '&nbsp;') + '</td>' +
            '          </tr>' +
            '        </table>' +
            '        </td>' +
            '      </tr>' +

            '      <tr style="border: 1pt solid #000; margin-top: 2pt;">' +
            '       <td colspan="3" style="vertical-align: middle; border-left: 1pt solid #000; border-right: 1pt solid #000; font-size: 7pt; line-height: 10pt;">' +
            '       <table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; table-layout:fixed;">' +
            '           <tr>' +
            '               <td style="width:50%; vertical-align: middle; margin-left: 0.5cm;"><strong>Lote:</strong> ' + (lote || '&nbsp;') + '</td>' +
            '               <td style="width:50%; vertical-align: middle;"><strong>Equipo:</strong> ' + (equipo || '&nbsp;') + '</td>' +
            '          </tr>' +
            '        </table>' +
            '        </td>' +
            '      </tr>' +

            '      <tr style="border: 1pt solid #000; margin-top: 2pt;">' +
            '       <td colspan="3" style="vertical-align: middle; border-left: 1pt solid #000; border-right: 1pt solid #000; font-size: 7pt; line-height: 10pt;">' +
            '       <table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; table-layout:fixed;">' +
            '           <tr>' +
            '               <td style="width:50%; vertical-align: middle; text-align: center;">' + barcodeHtml + '</td>' +
            '               <td style="width:50%; vertical-align: middle;"><strong>Cantidad:</strong> ' + (cantidad || '&nbsp;') + '</td>' +
            '          </tr>' +
            '        </table>' +
            '        </td>' +
            '      </tr>' +

            '      <tr style="border: 1pt solid #000; margin-top: 2pt;">' +
            '       <td colspan="3" style="vertical-align: middle; border-left: 1pt solid #000; border-right: 1pt solid #000; font-size: 7pt; line-height: 10pt;">' +
            '       <table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; table-layout:fixed;">' +
            '           <tr>' +
            '               <td style="width:50%; vertical-align: middle; margin-left: 0.5cm;"><strong>Desglose:</strong> ' + (desglose || '&nbsp;') + '</td>' +
            '               <td style="width:50%; vertical-align: middle; text-align: left;"> ' + (referencia || '&nbsp;') + '</td>' +
            '          </tr>' +
            '        </table>' +
            '        </td>' +
            '      </tr>' +

            '    </table>' +
            '  </body>' +
            '</pdf>'
          );
      
        } catch (e) {
          log.error("GenerarMarbetes", "Error: " + e.toString());
          throw e;
        }
    }

    /**
     * Genera un PDF de etiqueta tipo Coppel (CTLZ / COPPEL REG LEON).
     * Estructura: bloque superior con encabezado y datos en dos columnas;
     * línea horizontal; bloque inferior con LOTE a la izquierda y código de barras a la derecha.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaCoope(datos) {
        try {
          function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

          var ctlz           = safe(datos.ctlz || "CTLZ");
          var nombreRegion   = safe(datos.nombreRegion || datos.region || "COPPEL REG LEON");
          var producto       = safe(datos.producto || datos.descripcion || "DE FRESH MOMENTS");
          var tm             = safe(datos.tm || datos.tmNumero || "158788");
          var pedido         = safe(datos.pedido || "98567599");
          var factura        = safe(datos.factura || "19A6F72D-3982-4A12-AAE5-63AF5B6C25C9");
          var unidsFactura   = safe(datos.unidsFactura || datos.unidadesFactura || "576");
          var unidsLote      = safe(datos.unidsLote || datos.unidadesLote || "54");
          var lote           = safe(datos.lote || "0001/0011");
          var codigoBarras   = ((datos.codigoBarras || datos.codigo || "9856750200010011") + "").trim();
          var barcodeValueAttr = codigoBarras
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
          var barcodeHtml = barcodeValueAttr
            ? '<barcode codetype="code128" showtext="false" bar-width="0.8pt" bar-height="42pt" value="' + barcodeValueAttr + '"/>'
            : "&nbsp;";

          var LABEL_W = "15cm";
          var LABEL_H = "10cm";

          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            "<pdf>" +
            "  <head>" +
            "    <style type=\"text/css\">" +
            "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
            "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
            "      table { border-collapse: collapse; table-layout: fixed; }" +
            "    </style>" +
            "  </head>" +
            "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
            "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; border: 2pt solid #000; border-collapse: collapse; table-layout: fixed; font-size: 8pt;\">" +
            "      <tr style=\"height: 1cm;\">" +
            "        <td colspan=\"2\" align=\"center\" style=\"vertical-align: middle; text-align: center; font-size: 9pt;\">" + ctlz + "</td>" +
            "      </tr>" +
            "      <tr style=\"height: 1cm;\">" +
            "        <td colspan=\"2\" align=\"center\" style=\"text-align: center; font-size: 11pt; font-weight: bold;\">" + nombreRegion + "</td>" +
            "      </tr>" +

            "      <tr style=\"height: 0.8cm;\">" +
            "        <td style=\"width:30%; margin-left: 1.0cm; font-size:10pt; vertical-align:middle;\">" + producto + "</td>" +
            "        <td style=\"width:70%; margin-left: -2.0cm; font-size:10pt; vertical-align:middle;\">TM : " + tm + "</td>" +
            "      </tr>" +

            "      <tr style=\"height: 0.8cm;\">" +
            "        <td style=\"width:30%; margin-left: 1.0cm; font-size:10pt; vertical-align:middle;\">PEDIDO " + pedido + "</td>" +
            "        <td style=\"width:70%; margin-left: -2.0cm; font-size:10pt; line-height:8pt; white-space:normal; vertical-align:middle;\">FACTURA: " + factura + "</td>" +
            "      </tr>" +

            "      <tr style=\"height: 0.8cm;\">" +
            "        <td style=\"width:30%; margin-left: 1.0cm; font-size:10pt; vertical-align:middle;\">UNIDS.FACTURA:" + unidsFactura + "</td>" +
            "        <td style=\"width:70%; margin-left: -2.0cm; font-size:10pt; vertical-align:middle;\">UNIDS.LOTE: " + unidsLote + "</td>" +
            "      </tr>" +

            "      <tr>" +
            "        <td colspan=\"2\" style=\"padding: 1pt 0;\">&nbsp;</td>" +
            "      </tr>" +

            "      <tr style=\"height: 5.1cm;\">" +
            "        <td style=\"width:45%; border-top:1pt solid #000; border-right:1pt solid #000; padding:4pt; text-align:center; vertical-align:middle;\">" +
            "          <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%; margin: 0;\"> " +
            "          <tr><td align=\"center\" style=\"text-align: center; font-size: 18pt; font-weight: bold;\">LOTE</td></tr>" +
            "          <tr><td align=\"center\" style=\"text-align: center; font-size: 18pt; font-weight: bold; padding-top: 4pt;\">" + lote + "</td></tr></table>" +
            "        </td>" +
            "        <td align=\"center\" style=\"width:55%; border-top:1pt solid #000; padding:4pt; text-align:center; vertical-align:middle;\">" +
            "          " + barcodeHtml +
            "          " + "<table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%; margin-top: 0pt;\"><tr><td align=\"center\" style=\"text-align: center; font-size: 14pt;\">" + xmlEscape(codigoBarras) + "</td></tr></table>" +
            "        </td>" +
            "      </tr>" +

            "    </table>" +
            "  </body>" +
            "</pdf>"
          );
        } catch (e) {
          log.error("EtiquetaCoope", "Error: " + e.toString());
          throw e;
        }
    }

    /**
     * Genera un PDF de etiqueta Ilusión (No. CAJA, UPC, FECHA, TALLA, PROVEEDOR, CANTIDAD, MODELO, COLOR, CAJA).
     * Basada en EtiquetaCoope. Incluye tres códigos de barras: UPC (grande), CANTIDAD (pequeño), CAJA (ancho).
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaIlusion(datos) {
        try {
          function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }
          function attrEsc(v) {
            return (v + "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
          }

          var noCaja    = safe(datos.noCaja || datos.numCaja || "001");
          var upcRaw    = ((datos.upc || datos.upcCode || "888328120125") + "").trim().replace(/\s/g, "");
          var upcDisplay = (datos.upcDisplay || (upcRaw.length >= 12 ? upcRaw.replace(/(.)(.{5})(.{5})(.)/, "$1 $2 $3 $4") : upcRaw)).trim();
          var fecha    = safe(datos.fecha || "23052025");
          var talla    = safe(datos.talla || "UN");
          var proveedor = safe(datos.proveedor || "ZEI");
          var cantidad = safe(datos.cantidad || "54");
          var modelo   = safe(datos.modelo || "28072");
          var color    = safe(datos.color || "O72");
          var provRaw  = ((datos.proveedor || "ZEI") + "").trim();
          var fechaRaw = ((datos.fecha || "23052025") + "").trim();
          var noCajaRaw = ((datos.noCaja || datos.numCaja || "001") + "").trim();
          var cajaBarcode = (datos.cajaBarcode || (provRaw + fechaRaw + noCajaRaw) || "ZEI23052025001").toString().trim();
          
          var cajaBarcodeAttr = attrEsc(cajaBarcode);
          var upcAttr = attrEsc(upcRaw);
          var cantAttr = attrEsc(cantidad);
          var barcodeUpc  = upcAttr

          ? '<barcode codetype="EAN13" showtext="true" textfont="Helvetica" fontsize="12" bar-width="0.8pt" bar-height="25pt" value="' + upcAttr + '"/>'
          : "&nbsp;";
        
          var barcodeCant = cantAttr
          ? '<barcode codetype="code128" showtext="true" textfont="Helvetica" fontsize="16" bar-width="1.5pt" bar-height="26pt" value="' + cantAttr + '"/>'
          : "&nbsp;";
        
          var barcodeCaja = cajaBarcodeAttr
          ? '<barcode codetype="code128" showtext="true" textfont="Helvetica" fontsize="12" bar-width="0.9pt" bar-height="34pt" value="' + cajaBarcodeAttr + '"/>'
          : "&nbsp;";

          var LABEL_W = "15cm";
          var LABEL_H = "9.9cm";
          var H_ROW1  = "1.8cm";
          var H_ROW2  = "1.8cm";
          var H_ROW3  = "1.8cm";
          var H_ROW4  = "1.8cm";
          var H_ROW5  = "2.0cm";

          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            "<pdf>" +
            "  <head>" +
            "    <style type=\"text/css\">" +
            "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
            "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
            "      table { border-collapse: collapse; table-layout: fixed; }" +
            "    </style>" +
            "  </head>" +
            "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
            "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; border: 1pt solid #000; border-collapse: collapse; table-layout: fixed; font-size: 10pt;\">" +
            "      <tr style=\"height:" + H_ROW1 + ";\">" +
            "        <td align=\"center\" style=\"width:50%; text-align: center; vertical-align: middle; font-size: 14pt;\"><strong>No. CAJA:</strong> " + noCaja + "</td>" +
            "        <td style=\"width:50%; text-align: center; vertical-align: middle;\">" +
            "          <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr><td style=\"vertical-align: middle; font-size: 12pt; padding-right:6pt;\"><strong>UPC:</strong></td><td style=\"vertical-align: middle;\">" + barcodeUpc + "</td></tr></table>" +
            "        </td>" +
            "      </tr>" +
            "      <tr style=\"height:" + H_ROW2 + ";\">" +
            "        <td align=\"center\" style=\"text-align: center; vertical-align: middle;\"><strong>FECHA:</strong> " + fecha + "</td>" +
            "        <td style=\"padding: 2pt 6pt; vertical-align: middle;\"><strong>TALLA:</strong> " + talla + "</td>" +
            "      </tr>" +
            "      <tr style=\"height:" + H_ROW3 + ";\">" +
            "        <td align=\"center\" style=\"text-align: center; vertical-align: middle;\"><strong>PROVEEDOR:</strong> " + proveedor + "</td>" +
            "        <td style=\"padding: 4pt 6pt; vertical-align: middle;\">" +
            "          <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr><td style=\"vertical-align: middle; padding-right: 6pt;\"><strong>CANTIDAD:</strong></td><td align=\"left\" style=\"vertical-align: middle;\">" + barcodeCant + "</td></tr></table>" +
            "        </td>" +
            "      </tr>" +
            "      <tr style=\"height:" + H_ROW4 + ";\">" +
            "        <td align=\"center\" style=\"text-align: center; vertical-align: middle;\"><strong>MODELO:</strong> " + modelo + "</td>" +
            "        <td style=\"padding: 2pt 6pt; vertical-align: middle;\"><strong>COLOR:</strong> " + color + "</td>" +
            "      </tr>" +
            "      <tr style=\"height:" + H_ROW5 + ";\">" +
            "        <td align=\"right\" style=\"text-align: center; vertical-align: middle;\"><strong>CAJA:</strong></td>" +
            "        <td style=\"vertical-align: middle;\">" + barcodeCaja + "</td>" +
            "      </tr>" +
            "    </table>" +
            "  </body>" +
            "</pdf>"
          );
        } catch (e) {
          log.error("EtiquetaIlusion", "Error: " + e.toString());
          throw e;
        }
    }
      
    /**
     * Genera un PDF de etiqueta Santory (pedido SANTORY).
     * Incluye logo/texto Santory, razón social, fecha de entrega, orden de compra,
     * temporada, marca, modelo, cantidad, prepack y # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaSantory(datos) {
        try {
          function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }
          
          // Datos principales
          var logoTexto   = safe(datos.logoTexto || "Santory");
          var empresa     = safe(datos.empresa || "ZERMAT INTERNACIONAL SA DE CV");
          var fechaEnt    = safe(datos.fechaEntrega || datos.fecha || "22/05/2025");
          var ordenCompra = safe(datos.ordenCompra || datos.oc || "SO21454");
          var temporada   = safe(datos.temporada || datos.coleccion || "PRIMAVERA/VERANO");
          var marca       = safe(datos.marca || "SANTORY");
          var modelo      = safe(datos.modelo || "ZS67518");
          var cantidad    = safe(datos.cantidad || "180");
          var prepackTxt  = safe(datos.prepackTexto || "15 de 12 pzs");
          var numCaja     = safe(datos.numCaja || datos.noCaja || "1");
          var totalCajas  = safe(datos.totalCajas || "26");

          var LABEL_W = "15cm";
          var LABEL_H = "10cm";
          var FONDO = "https://11081497.app.netsuite.com/core/media/media.nl?id=62724&c=11081497&h=jQ2DSzincC61evJcBBjF9n-xrrtjd4HCXmYAwgQ1blgSVUgf";
          FONDO = xmlEscape(FONDO);


          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            "<pdf>" +
            "  <head>" +
            "    <style type=\"text/css\">" +
            "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
            "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
            "      table { border-collapse: collapse; table-layout: fixed; }" +
            "    </style>" +
            "  </head>" +
            "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
            "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; background-image:url(" + FONDO + "); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +

            "      <tr style=\"height: 2cm; margin-top: 2.8cm; align-items: center; justify-content: center;\" ><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:60%; margin-left: 1.5cm; margin-top: 1cm; vertical-align:top; text-align:center; font-size:14pt; font-weight:bold;\">" + fechaEnt + "</td>" +
            "        <td style=\"width:40%; vertical-align:top; text-align:center; font-size:14pt; font-weight:bold;\">" + marca + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm; margin-top: 0.2cm; align-items: center; justify-content: center;\" ><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:65%; margin-left: 5.0cm; vertical-align:top; text-align:center; font-size:14pt; font-weight:bold;\"></td>" +
            "        <td style=\"width:35%; vertical-align:top; text-align:center; font-size:14pt; font-weight:bold;\">" + modelo + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm; margin-top: 1.0cm; align-items: center; justify-content: center;\" ><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:65%; margin-top: -0.3cm; margin-left: 2.5cm; vertical-align:top; text-align:center; font-size:16pt; font-weight:bold;\">" + ordenCompra + "</td>" +
            "        <td style=\"width:35%; margin-top: -0.2cm; margin-left: 0.8cm; vertical-align:top; text-align:center; font-size:19pt; font-weight:bold;\">" + cantidad + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm; margin-top: 0.1cm; align-items: center; justify-content: center;\" ><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:65%; margin-left: 5.0cm; vertical-align:top; text-align:center; font-size:14pt; font-weight:bold;\"></td>" +
            "        <td style=\"width:35%; margin-left: 1.3cm; vertical-align:top; text-align:center; font-size:14pt; font-weight:bold;\">" + prepackTxt + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm; margin-top: 0.1cm; align-items: center; justify-content: center;\" ><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:60%; margin-left: 1.6cm; vertical-align:top; text-align:center; font-size:13pt; font-weight:bold;\">" + temporada + "</td>" +
            "        <td style=\"width:20%; margin-left: 1.6cm; margin-top: 0.4cm; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;\">" + numCaja + "</td>" +
            "        <td style=\"width:20%; margin-left: 0.2cm; margin-top: 0.4cm; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;\">" + totalCajas + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +


            "    </table>" +
            "  </body>" +
            "</pdf>"
          );
        } catch (e) {
          log.error("EtiquetaSantory", "Error: " + e.toString());
          throw e;
        }
    }

    function EtiquetaPallets(datos) {
      try {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }
        
        // Datos principales
        var pallet       = safe(datos.marca || "28-A");
        var pais      = safe(datos.modelo || "México");
        var pedido    = safe(datos.cantidad || "312315");
        var cajas     = safe(datos.numCaja || datos.noCaja || "1");
        var peso  = safe(datos.totalCajas || "260 Kg");

        var LABEL_W = "15cm";
        var LABEL_H = "10cm";
        var FONDO = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=63709&c=11081497_SB1&h=3CRdZoqaPX_8WdseQuAW565aku5TS9iZ7A5uzSFkCuKvJXCB";
        FONDO = xmlEscape(FONDO);

        var barcodeCant = pedido
        ? '<barcode codetype="code128" showtext="false" textfont="Helvetica" fontsize="16" bar-width="1.5pt" bar-height="26pt" value="' + pedido + '"/>'
        : "&nbsp;";


        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; background-image:url(" + FONDO + "); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +

          "      <tr style=\"height: 1cm; margin-top: 0.0cm; align-items: center; justify-content: center;\" ><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td style=\"width:90%; margin-left: 3.5cm; margin-top: 1cm; vertical-align:top; text-align:center; font-size:24pt; font-weight:bold;\">" + barcodeCant + "</td>" +
          "        <td style=\"width:10%; vertical-align:top; text-align:center; font-size:32pt; font-weight:bold;\"></td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1cm; margin-top: 0.8cm; align-items: center; justify-content: center;\" ><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td style=\"width:60%; margin-left: 4.5cm; margin-top: 0.8cm; vertical-align:top; text-align:center; font-size:24pt; font-weight:bold;\">" + pedido + "</td>" +
          "        <td style=\"width:40%; vertical-align:top; text-align:center; font-size:32pt; font-weight:bold;\"></td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1cm; margin-top: 0.6cm; align-items: center; justify-content: center;\" ><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td style=\"width:60%; margin-left: 1.5cm; margin-top: 0.5cm; vertical-align:top; text-align:center; font-size:24pt; font-weight:bold;\">" + pais + "</td>" +
          "        <td align=\"center\" style=\"width:40%; vertical-align:top; text-align:center; font-size:34pt; font-weight:bold;\">" + pallet + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1cm; margin-top: 0.8cm; align-items: center; justify-content: center;\" ><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td style=\"width:60%; margin-left: 4.0cm; margin-top: 0.4cm; vertical-align:top; text-align:center; font-size:24pt; font-weight:bold;\">" + cajas + "</td>" +
          "        <td align=\"center\" style=\"width:40%; margin-left: 0.5cm; margin-top: 0.4cm; vertical-align:top; text-align:center; font-size:24pt; font-weight:bold;\">" + peso + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +



          "    </table>" +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaSantory", "Error: " + e.toString());
        throw e;
      }
    }

    /**
     * Genera un PDF de etiqueta Sasha (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaSasha(datos) {
        try 
        {
          function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

          var codigo       = safe(datos.codigo || "82490");
          var inicio       = safe(datos.inicio || "1  / 2");
          var sku          = safe(datos.sku || "2218351");
          var color        = safe(datos.color || "ROJO");
          var colorno      = safe(datos.colorno || "083");
          var orden        = safe(datos.colorno || "OC-1093134");
          var descripcion  = safe(datos.colorno || "FR P/CAB ROCK TONIC FOR HIM BY SHASA 60ML");
          var descripcion2 = safe(datos.colorno || "SHASA");
          var cantidad    = safe(datos.cantidad || "180");


          var LABEL_W = "7.5cm";
          var LABEL_H = "7.5cm";
          var FONDO = (datos.fondo || datos.backgroundUrl || "https://11081497.app.netsuite.com/core/media/media.nl?id=62725&c=11081497&h=7mWylZwLngmZf2ZagadEqdKUDptQB7mroNljx9MPSagt3Y0b").toString();
          FONDO = xmlEscape(FONDO);

          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            "<pdf>" +
            "  <head>" +
            "    <style type=\"text/css\">" +
            "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
            "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
            "      table { border-collapse: collapse; table-layout: fixed; }" +
            "    </style>" +
            "  </head>" +
            "  <body size=\"75mm 75mm\" margin=\"0mm\" padding=\"0mm\">" +
            "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; background-image:url(" + FONDO + "); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +
            
            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:85%; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\"></td>" +
            "        <td style=\"width:15%; margin-top: 0.03cm; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\">" + codigo + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:40%; margin-top: -0.2cm; margin-left: 1.8cm; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;\">" + sku + "</td>" +
            "        <td style=\"width:60%; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:85%; vertical-align:top; text-align:center; font-size:12pt; font-weight:bold;\"></td>" +
            "        <td style=\"width:15%; margin-top: -0.9cm; vertical-align:top; text-align:center; font-size:12pt; font-weight:bold;\">" + inicio + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:40%; margin-top: -1.0cm; margin-left: 2.3cm; vertical-align:top; text-align:center; font-size:16pt; font-weight:bold;\">" + color + "</td>" +
            "        <td style=\"width:60%; margin-top: -1.0cm; margin-left: 1.5cm; vertical-align:top; text-align:center; font-size:16pt; font-weight:bold;\">" + colorno + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:85%; margin-left: 2.3cm; margin-top: -1.0cm; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;\">" + orden + "</td>" +
            "        <td style=\"width:15%; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-left: 0.3cm; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\">" + descripcion + "</td>" +
            "        <td style=\"width:5%; vertical-align:top; text-align:center; font-size:9pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-left: 0.3cm; margin-top: -0.3cm; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\">" + descripcion2 + "</td>" +
            "        <td style=\"width:5%; vertical-align:top; text-align:center; font-size:9pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:78%; vertical-align:top; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
            "        <td style=\"width:22%; margin-top: -0.4cm; vertical-align:top; text-align:center; font-size:20pt; font-weight:bold;\">" + cantidad + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +


            "    </table>" +
            "  </body>" +
            "</pdf>"
          );
        } catch (e) {
          log.error("EtiquetaSasha", "Error: " + e.toString());
          throw e;
        }
    }

    /**
     * Genera un PDF de etiqueta Suburbia (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaSuburbia(datos) {
        try 
        {
          function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

          var tienda       = safe(datos.tienda || "491");
          var bloque       = safe(datos.bloque || "A2");          
          var cita        = safe(datos.cita || "000008060");          
          var Razon_social  = safe(datos.razon || "Zermat S.A. de C.V.");
          var Nombre_prove  = safe(datos.proveedor || "SUBURBIA MIGUEL ANGEL DE QUEVEDO");
          var No_proveedor  = safe(datos.No_proveedor || "145538");
          var pedido        = safe(datos.pedido || "1093134");
          var codigo_barra  = safe(datos.sku || "028535177");
          var cantidad      = safe(datos.cantidad || "4");
          var inicio        = safe(datos.inicio || "1  / 1");


          var LABEL_W = "15.0cm";
          var LABEL_H = "10.0cm";
          var FONDO = (datos.fondo || datos.backgroundUrl || "https://11081497.app.netsuite.com/core/media/media.nl?id=62726&c=11081497&h=9g9L6vlhV6TRmF4W9OHgE8kYxvAskqRwhix0lAhDmxzthXbc").toString();
          FONDO = xmlEscape(FONDO);

          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            "<pdf>" +
            "  <head>" +
            "    <style type=\"text/css\">" +
            "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
            "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
            "      table { border-collapse: collapse; table-layout: fixed; }" +
            "    </style>" +
            "  </head>" +
            "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
            "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; background-image:url(" + FONDO + "); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +
            
            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:70%; margin-top: 0.5cm; margin-left: 4.5cm; vertical-align:top; text-align:center; font-size:32pt; font-weight:bold;\">" + tienda + "</td>" +
            "        <td style=\"width:30%; margin-top: 0.5cm; vertical-align:top; text-align:center; font-size:32pt; font-weight:bold;\">" + bloque + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-left: 0.5cm; vertical-align:top; text-align:center; font-size:16pt; font-weight:bold;\">" + Nombre_prove + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-left: 2.7cm; vertical-align:top; font-size:24pt; text-align:center;  font-weight:bold;\">" + cita + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:24pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-top: 0.3cm; margin-left: 8.5cm; vertical-align:top; font-size:18pt; text-align:center;  font-weight:bold;\">" + No_proveedor + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-top: 0.1cm; margin-left: 7.5cm; vertical-align:top; font-size:18pt; text-align:center;  font-weight:bold;\">" + Razon_social + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-top: -0.1cm; margin-left: 8.5cm; vertical-align:top; font-size:18pt; text-align:center;  font-weight:bold;\">" + pedido + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-top: -0.3cm; margin-left: 8.5cm; vertical-align:top; font-size:18pt; text-align:center;  font-weight:bold;\">" + codigo_barra + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-top: -0.3cm; margin-left: 9.5cm; vertical-align:top; font-size:18pt; text-align:center;  font-weight:bold;\">" + cantidad + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td style=\"width:95%; margin-top: 0.0cm; margin-left: 9.5cm; vertical-align:top; font-size:18pt; text-align:center;  font-weight:bold;\">" + inicio + "</td>" +
            "        <td style=\"width:5%;  vertical-align:top; text-align:center;  font-size:18pt; font-weight:bold;\"></td>" +
            "      </tr></table>" +
            "      </td></tr>" +



            "    </table>" +
            "  </body>" +
            "</pdf>"
          );
        } catch (e) {
          log.error("EtiquetaSasha", "Error: " + e.toString());
          throw e;
        }
    }

    /**
     * Genera un PDF de etiqueta Suburbia (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaSuburbiaEntrega(datos) {
        try 
        {
          function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

          var articulo       = safe(datos.articulo || "080 - L ECATEPEC");
          var seccion       = safe(datos.seccion || "Sección - 285 ROPA INTERIOR");          
          var cita        = safe(datos.cita || "000008060");          
          var Razon_social  = safe(datos.razon || "Zermat S.A. de C.V.");
          var Nombre_prove  = safe(datos.proveedor || "132190 - GRUPO GARDEA S.A. de C.V.");
          var fecha_hora    = safe(datos.fecha_hora || "22/05/2025 10:00:00");
          var No_proveedor  = safe(datos.No_proveedor || "145538");
          var codigo        = safe(datos.codigo || "MES0000000431");
          var pedido        = safe(datos.pedido || "1093134");
          var codigo_barra  = safe(datos.sku || "028535177");
          var cantidad      = safe(datos.cantidad || "4");
          var inicio        = safe(datos.inicio || "1 de 4");


          var LABEL_W = "15.0cm";
          var LABEL_H = "10.0cm";
          var FONDO = (datos.fondo || datos.backgroundUrl || "").toString();
          FONDO = xmlEscape(FONDO);

          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            "<pdf>" +
            "  <head>" +
            "    <style type=\"text/css\">" +
            "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
            "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
            "      table { border-collapse: collapse; table-layout: fixed; }" +
            "    </style>" +
            "  </head>" +
            "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
            "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; background-image:url(" + FONDO + "); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +
            
            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; border-bottom: 1pt solid #FF0080; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;\">ENTREGA MERCANCIA</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td align=\"left\" style=\"width:70%; margin-left: 1.5cm; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\">" + fecha_hora + "</td>" +
            "        <td align=\"left\" style=\"width:30%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\">" + No_proveedor + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\">"+ codigo + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\">"+ Nombre_prove + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\"> PO : "+ pedido + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.5cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\"> HU : "+ codigo_barra + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 0.8cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:20pt; font-weight:bold;\"> HU : "+ articulo + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td colspan=\"2\" align=\"center\" style=\"width:95%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:20pt; font-weight:bold;\"> HU : "+ seccion + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td align=\"center\" style=\"width:70%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\"> Piezas :" + cantidad + "</td>" +
            "        <td align=\"left\" style=\"width:30%; vertical-align:middle; margin-top: 0.3cm; margin-left: -0.8cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\"> Bultos :" + inicio + "</td>" +
            "      </tr></table>" +
            "      </td></tr>" +

            "      <tr style=\"height: 1.0cm;\"><td>" +
            "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
            "        <td align=\"center\" style=\"width:70%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\"> Sello 1 :</td>" +
            "        <td align=\"left\" style=\"width:30%; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;\"> Sello 2 :</td>" +
            "      </tr></table>" +
            "      </td></tr>" +







            "    </table>" +
            "  </body>" +
            "</pdf>"
          );
        } catch (e) {
          log.error("EtiquetaSasha", "Error: " + e.toString());
          throw e;
        }
    }

    /**
     * Genera el contenido de una hoja (tabla) para Predistribucion Sasha.
     * Un objeto: { pedido, tienda, lineas, index_line, todos } -> HTML de la tabla.
     */
    function _hojaPredistribucionSasha(obj, todos, indexLine, safe, LABEL_W, LABEL_H, FONDO) {
      var lineas = obj.lineas && Array.isArray(obj.lineas) ? obj.lineas : [
        { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '6' }
      ];
      var totalNum = 0;
      for (var l = 0; l < lineas.length; l++) {
        totalNum += parseInt(lineas[l].cantidad, 10) || 0;
      }
      var total = safe(String(totalNum));
      var index_line = safe(String(indexLine));
      var todosStr = safe(String(todos));
      var pedido = safe(obj.pedido || '1093134');
      var tienda = safe(obj.tienda || '  T001-DF, PLAZA UNIVERSIDAD');

      var filasLineas = '';
      for (var i = 0; i < lineas.length; i++) {
        var lin = lineas[i];
        var itemSafe = safe(lin.item || '');
        var descSafe = safe(lin.descripcion || '');
        var cantSafe = safe(lin.cantidad || '');
        var barcodeItem = itemSafe
          ? '<barcode codetype="code128" showtext="false" textfont="Helvetica" fontsize="6" bar-width="1.0pt" bar-height="6pt" value="' + itemSafe + '"/>'
          : '&nbsp;';
        var barcodeCant = cantSafe
          ? '<barcode codetype="code128" showtext="false" textfont="Helvetica" fontsize="6" bar-width="1.0pt" bar-height="6pt" value="' + cantSafe + '"/>'
          : '&nbsp;';
        filasLineas +=
          '           <tr style="height: 1.0cm;">' +
          '             <td align="center" style="width:64%; font-size: 9pt; vertical-align: bottom; margin-left: 0.5cm; border: 1pt solid #000; border-top: none; border-bottom: none; border-right: none; white-space: nowrap;">' + barcodeItem + '</td>' +
          '             <td align="center" style="width:30%; font-size: 9pt; vertical-align: bottom; border: 1pt solid #000; border-top: none; border-bottom: none; border-left: none; font-weight: bold;">' + barcodeCant + '</td>' +
          '           </tr>' +
          '           <tr style="height: 1.0cm;">' +
          '             <td align="center" style="width:64%; font-size: 9pt; margin-left: 0.5cm; vertical-align: middle; border: 1pt solid #000; border-top: none; border-right: none; white-space: nowrap;">' + itemSafe + ' - ' + descSafe + '</td>' +
          '             <td align="center" style="width:30%; font-size: 24pt; vertical-align: middle; border: 1pt solid #000; border-top: none; border-left: none; font-weight: bold;">' + cantSafe + '</td>' +
          '           </tr>';
      }

      return (
        '    <table cellspacing="0" cellpadding="0" style="width:' + LABEL_W + '; height:' + LABEL_H + '; background-image:url(' + FONDO + '); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;">' +
        '      <tr style="height: 1.0cm;"><td style="margin-top: 1.5cm;">' +
        '        <table cellspacing="0" cellpadding="0" style="width:100%;"><tr>' +
        '        <td align="left" style="width:95%; margin-left: 0.5cm; vertical-align:middle; margin-top: 0.3cm; vertical-align:top; text-align:center; font-size:10pt; font-weight:bold;">Ped : ' + pedido + '</td>' +
        '      </tr></table>' +
        '      </td></tr>' +
        '      <tr style="height: 1.0cm;"><td>' +
        '        <table cellspacing="0" cellpadding="0" style="width:100%;"><tr>' +
        '        <td align="center" style="width:20%; border: 1pt solid #000; border-right: none; margin-left: 0.5cm; vertical-align:middle; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;">TIENDA</td>' +
        '        <td align="left" padding-left="0.5cm" style="width:72%; border: 1pt solid #000; vertical-align:middle; vertical-align:top; text-align:center; font-size:18pt; font-weight:bold;">' + tienda + '</td>' +
        '      </tr></table>' +
        '      </td></tr>' +
        '      <tr style="height: 1.0cm;"><td>' +
        '        <table cellspacing="0" cellpadding="0" style="width:100%;"><tr>' +
        '        <td align="center" style="width:31%; border: 1pt solid #000; border-right: none; margin-left: 0.5cm; vertical-align:middle; vertical-align:top; text-align:center; font-size:12pt; font-weight:bold;">CODIGO</td>' +
        '        <td align="center" style="width:31%; border: 1pt solid #000; border-right: none; vertical-align:middle; vertical-align:top; text-align:center; font-size:12pt; font-weight:bold;">DESCRIPCION</td>' +
        '        <td align="center" style="width:30%; border: 1pt solid #000; vertical-align:middle; vertical-align:top; text-align:center; font-size:12pt; font-weight:bold;">CANTIDAD</td>' +
        '      </tr></table>' +
        '      </td></tr>' +
        '      <tr style="height: 2.0cm;"><td colspan="3" style="margin-top: -0.4cm;">' +
        '        <table cellspacing="0" cellpadding="0" style="width:100%;">' +
        filasLineas +
        '        </table>' +
        '        </td></tr>' +
        '      <tr style="height: 2.0cm;"><td colspan="3" style="margin-top: 0.0cm;">' +
        '        <table cellspacing="0" cellpadding="0" style="width:100%;">' +
        '           <tr style="height: 1.0cm;">' +
        '             <td align="right"  style="width:64%; border: 1pt solid #000; border-right: none; margin-left: 0.5cm; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;">TOTAL</td>' +
        '             <td align="center" style="width:30%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;">' + total + '</td>' +
        '           </tr>' +
        '        </table>' +
        '      </td></tr>' +
        '      <tr style="height: 2.0cm;"><td colspan="3" style="margin-top: -1.0cm;">' +
        '        <table cellspacing="0" cellpadding="0" style="width:100%;">' +
        '           <tr style="height: 1.0cm;">' +
        '              <td align="center" style="width:64%; border: 1pt solid #000; border-right: none; border-top: none; margin-left: 0.5cm; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;"></td>' +
        '              <td align="center" style="width:30%; border: 1pt solid #000; border-left: none;  border-top: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;">CAJA ' + index_line + ' DE ' + todosStr + '</td>' +
        '           </tr>' +
        '        </table>' +
        '      </td></tr>' +
        '    </table>'
      );
    }

    /**
     * Genera un PDF para Predistribucion Sasha.
     * Por cada elemento del array (ej. datosPrueba) se genera una hoja con: pedido, encabezado de tabla, detalle de lineas, total y "CAJA X DE Y".
     * datos puede ser un array de objetos o un solo objeto.
     */
    function EtiquetaPredistribucionSasha(datos) {
      try {
        function safe(v) { return xmlEscape(((v == null ? '' : v) + '').trim()); }

        var LABEL_W = '21.9cm';
        var LABEL_H = '27.94cm';

        // Objeto de prueba: por cada elemento se lanza una hoja
        var datosPrueba = [
          {
            pedido: '1093134',
            tienda: '  T001-DF, PLAZA UNIVERSIDAD SUC 1',
            lineas: [
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '6' },
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '6' },
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '6' }
            ]
          },
          {
            pedido: '1093136',
            tienda: '  T001-DF, PLAZA UNIVERSIDAD SUC 2',
            lineas: [
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '5' },
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '6' },
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '8' }
            ]
          },
          {
            pedido: '1093135',
            tienda: '  T001-DF, PLAZA UNIVERSIDAD SUC 3',
            lineas: [
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '3' },
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '9' },
              { item: '2218383028000', descripcion: 'BODY SHASA COCONUT SHAKE GLITTER 120 ML NVO ', cantidad: '11' }
            ]
          }
        ];

        var lista = [];
        if (Array.isArray(datos) && datos.length > 0) {
          lista = datos;
        } else if (datos && datos.pedido) {
          lista = [datos];
        } else {
          lista = datosPrueba;
        }

        var todos = lista.length;
        var FONDO = (lista[0] && (lista[0].fondo || lista[0].backgroundUrl)) ? xmlEscape((lista[0].fondo || lista[0].backgroundUrl).toString()) : '';

        var head =
          '  <head>' +
          '    <style type="text/css">' +
          '      @page { size: ' + LABEL_W + ' ' + LABEL_H + '; margin: 0; }' +
          '      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }' +
          '      table { border-collapse: collapse; table-layout: fixed; }' +
          '    </style>' +
          '  </head>';

        var html = '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">\n<pdf>\n' + head + '\n';

        for (var idx = 0; idx < lista.length; idx++) {
          var obj = lista[idx];
          var contenido = _hojaPredistribucionSasha(obj, todos, idx + 1, safe, LABEL_W, LABEL_H, FONDO);
          if (idx === 0) {
            html += '  <body size="215.9mm 279.4mm" margin="0mm" padding="0mm">\n' + contenido + '\n  </body>';
          } else {
            html += '\n  <body size="215.9mm 279.4mm" margin="0mm" padding="0mm">\n' + contenido + '\n  </body>';
          }
        }

        html += '\n</pdf>';
        return html;
      } catch (e) {
        log.error('PredistribucionSasha', 'Error: ' + e.toString());
        throw e;
      }
    }

    /**
     * Genera un PDF de etiqueta Suburbia (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaPrePackSantory(datos) {
      try 
      {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

        var codigo  = safe(datos.codigo || "MES0000000431");
        var LABEL_W = "7.5cm";
        var LABEL_H = "7.5cm";

        var barcodeItem = codigo
        ? '<barcode codetype="code128" showtext="true" textfont="Helvetica" fontsize="24" bar-width="1.0pt" bar-height="24pt" value="' + codigo + '"/>'
        : '&nbsp;';


        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"75mm 75mm\" margin=\"0mm\" padding=\"0mm\">" +
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +
          
          "      <tr style=\"height: 2.0cm;\">" +
          "        <td align=\"center\" style=\"width:100%; vertical-align:middle; margin-top: 1.5cm; vertical-align:top; text-align:center; font-size:19pt; font-weight:bold;\">ETIQUETA PREPACK</td>" +
          "      </tr>" +

          "      <tr style=\"height: 5.0cm;\">" +
          "        <td align=\"center\" style=\"width:100%; vertical-align:middle; margin-top: 1.1cm; vertical-align:top; text-align:center; font-weight:bold;\">" + barcodeItem + "</td>" +
          "      </tr>" +

          "    </table>" +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaSasha", "Error: " + e.toString());
        throw e;
      }
    }

    /**
     * Genera un PDF para etiqueta Frogs (layout tipo tabla como la imagen).
     * Campos esperados en `datos`:
     *  - oc:     Orden de compra (columna O.C.)
     *  - destino: Destino
     *  - sku:    SKU (texto bajo el código de barras)
     *  - skuBarcode: valor para el código de barras (si no se indica se usa `sku`)
     *  - codigoZermat: Código Zermat
     *  - descripcion1, descripcion2: líneas de descripción
     *  - cantidad: Cantidad de piezas
     *  - lote:    Lote (opcional)
     */
    function EtiquetaFrogs(datos) {
        try 
        {
          function safe(v) { return xmlEscape(((v == null ? '' : v) + '').trim()); }

          var oc           = safe(datos.oc || '7,743');
          var destino      = safe(datos.destino || 'MZT-CBS');
          var sku          = safe(datos.sku || '1000004996209');
          var skuBarcode   = safe(datos.skuBarcode || datos.sku || '1000004996209');
          var codigoZermat = safe(datos.codigoZermat || '42617');
          var descripcion1 = safe(datos.descripcion1 || 'FRAGANCIA P/NIÑA MIKA 58 ML');
          var descripcion2 = safe(datos.descripcion2 || 'MIKA 58 ML');
          var cantidad     = safe(datos.cantidad || '54');
          var lote         = safe(datos.lote || '');

          var LABEL_W = '15.0cm';
          var LABEL_H = '10.0cm';

          var barcodeSku = skuBarcode
            ? '<barcode codetype="code128" showtext="true" textfont="Helvetica" fontsize="6" bar-width="0.5pt" bar-height="8pt" value="' + skuBarcode + '"/>'
            : '&nbsp;';

          return (
            '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
            '<pdf>' +
            '  <head>' +
            '    <style type="text/css">' +
            '      @page { size: ' + LABEL_W + ' ' + LABEL_H + '; margin: 0; }' +
            '      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }' +
            '      table { border-collapse: collapse; table-layout: fixed; }' +
            '      .tbl {  }' +
            '      .tbl th, .tbl td { border: 1pt solid #000; padding: 2pt; }' +
            '      .hdr { font-weight: bold; text-align: center; }' +
            '    </style>' +
            '  </head>' +
            '  <body size="150mm 100mm" margin="0mm" padding="0mm">' +
            '    <table cellspacing="0" cellpadding="0" style ="border-collapse: collapse; table-layout: fixed; width:' + LABEL_W + '; height:' + LABEL_H + '; border: 1.5pt solid #000; font-size: 9pt; ">'+
            '      <tr style="height:1.2cm;">' +
            '        <th align="center" style="width:10%; border: 1pt solid #000; border-left: none; text-align:center; font-size:8pt; font-weight:bold; vertical-align:middle;">O.C.</th>' +
            '        <th align="center" style="width:18%; border: 1pt solid #000; border-left: none; text-align:center; font-size:8pt; font-weight:bold; vertical-align:middle;">DESTINO</th>' +
            '        <th align="center" style="width:22%; border: 1pt solid #000; border-left: none; text-align:center; font-size:8pt; font-weight:bold; vertical-align:middle;">SKU</th>' +
            '        <th align="center" style="width:10%; border: 1pt solid #000; border-left: none; text-align:center; font-size:8pt; font-weight:bold; vertical-align:middle;">CODIGO<br/>ZERMAT</th>' +
            '        <th align="center" style="width:26%; border: 1pt solid #000; border-left: none; text-align:center; font-size:8pt; font-weight:bold; vertical-align:middle;">DESCRIPCION</th>' +
            '        <th align="center" style="width:7%;  border: 1pt solid #000; border-left: none; text-align:center; font-size:5pt; font-weight:bold; vertical-align:middle;" >CANTIDAD<br/>PZ</th>' +
            '        <th align="center" style="width:7%;  border: 1pt solid #000; border-left: none; text-align:center; font-size:8pt; font-weight:bold; vertical-align:middle;" >LOTE</th>' +
            '      </tr>' +
            '      <tr style="height:0.8cm;">' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;">' + oc + '</td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;">' + destino + '</td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center;">' + barcodeSku +'</td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;">' + codigoZermat + '</td>' +
            '        <td align="left" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:left; vertical-align:middle; font-size:6pt;">' + descripcion1 + '</td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;">' + cantidad + '</td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;">' + lote + '</td>' +
            '      </tr>' +
            // Filas vacías como en el ejemplo (rejilla inferior)
            '      <tr style="height:0.8cm;">' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="left" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:left; vertical-align:middle; font-size:6pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '      </tr>' +
            '      <tr style="height:0.8cm;">' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="left" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:left; vertical-align:middle; font-size:6pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '      </tr>' +
            '      <tr style="height:0.8cm;">' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="left" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:left; vertical-align:middle; font-size:6pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '        <td align="center" style="border: 1pt solid #000; border-left: none; border-top: none; text-align:center; vertical-align:middle; font-size:8pt;"></td>' +
            '      </tr>' +
            
            '    </table>' +
            '  </body>' +
            '</pdf>'
          );
        } catch (e) {
          log.error('EtiquetaFrogs', 'Error: ' + e.toString());
          throw e;
        }
    }

    /**
     * Genera un PDF de etiqueta Sasha (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaContenedor(datos) {
      try 
      {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

        var codigo              = safe(datos.codigo || "FT06-PGOPE-10");
        var sku                 = safe(datos.sku || "200002066392");
        var orden_fabrica       = safe(datos.ordenfab || "WOF11998143");
        var lote                = safe(datos.lote || "251103");
        var lote_acondicionado  = safe(datos.loteaco || "10M25");
        var provedor            = safe(datos.provedor || "ZERMAT INTERNACIONAL");
        var caducidad           = safe(datos.caducidad || "NOV-30");
        var fecha_entrega       = safe(datos.fecha_ent || "10-DIC-25");
        var Usuario             = safe(datos.Usuario || "Alejandro");
        var f_lote              = safe(datos.f_lote || "MAY-30");
        var fe_lote             = safe(datos.fe_lote || "NOV-29");
        var cantidad            = safe(datos.cantidad || "6");
        var caja                = safe(datos.caja || "CAJA D");
        var conteo              = safe(datos.conteo || "1 de 19");
        var codigo_item         = safe(datos.codigo_item || "43039");
        var descripcion         = safe(datos.descripcion || "FR P/CAB ROCK TONIC FOR HIM BY SHASA 60ML");
        var cantidad_item       = safe(datos.cantidad_item || "54");
        

        var LABEL_W = "12.0cm";
        var LABEL_H = "8.80cm";

        var barcodeSku = sku
        ? '<barcode codetype="code128" showtext="false" textfont="Helvetica" fontsize="6" bar-width="1.0pt" bar-height="8pt" value="' + sku + '"/>'
        : '&nbsp;';

        var FONDO = (datos.fondo || datos.backgroundUrl || "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=63608&c=11081497_SB1&h=CsNIcfop8LupiDtk0g9FJZCTQ6KS-RpIF4PPsGWPrOjK22ff").toString();
        FONDO = xmlEscape(FONDO);

        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"120mm 88mm\" margin=\"0mm\" padding=\"0mm\">" +
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; background-image:url(" + FONDO + "); background-repeat:no-repeat; background-size:100% 100%; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +
          
          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td style=\"width:15%; margin-left: 0.6cm;  margin-top: 0.2cm; vertical-align:top; text-align:center; font-size:6pt; font-weight:bold;\">" + codigo + "</td>" +
          "        <td colspan=\"3\" style=\"width:85%; margin-top: 0.5cm; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\"></td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td colspan=\"3\" style=\"width:40%; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\"></td>" +
          "        <td style=\"width:60%; margin-top: -0.3cm; vertical-align:top; text-align:center; font-size:8pt; font-weight:bold;\">" + barcodeSku + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" colspan=\"3\" style=\"width:70%; margin-top: 0.2cm; margin-left: 1.0cm;  vertical-align:top; text-align:center; font-size:12pt; font-weight:bold;\">IDENTIFICACION DE PRODUCTO</td>" +
          "        <td align=\"center\" style=\"width:30%; margin-top: 0.3cm; margin-left: 0.5cm; vertical-align:top; text-align:center; font-size:9pt; font-weight:bold;\">" + sku + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align:middle; font-size:7pt; font-weight:bold;\">Recepción</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; margin-left: 0.3cm; vertical-align:middle; font-size:7pt; font-weight:bold;\">Orden Fabrica</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align:middle; font-size:7pt; font-weight:bold;\">Lote</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; margin-left: 0.3cm; vertical-align:middle; font-size:7pt; font-weight:bold;\">Lote Acondicionado</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align:middle; font-size:11pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; margin-left: 0.3cm; vertical-align:middle; font-size:10pt; font-weight:bold;\">" + orden_fabrica + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align:middle; font-size:14pt; font-weight:bold;\">" + lote + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align:middle; font-size:14pt; font-weight:bold;\">" + lote_acondicionado + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:35%; margin-top: 0.2cm; margin-left: -0.2cm; vertical-align: middle; font-size:9pt; font-weight:bold;\">Proveedor</td>" +
          "        <td align=\"center\" style=\"width:10%; margin-top: 0.2cm; vertical-align: middle; font-size:6pt; white-space: pre-line; \">" + provedor + "</td>" +
          "        <td align=\"center\" style=\"width:30%; margin-top: 0.2cm; vertical-align: middle; font-size:9pt; font-weight:bold;\">Caducidad</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:14pt; font-weight:bold;\">" + caducidad + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"left\" style=\"width:25%; margin-top: 0.2cm; margin-left: 0.5cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Fecha Fab Entrega</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; margin-left: 0.4cm; vertical-align: middle; font-size:14pt; font-weight:bold;\">" + fecha_entrega + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Surtido Nac</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Surtido Int</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Empacado Por</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; margin-left: 0.3cm; vertical-align: middle; font-size:12pt; font-weight:bold;\">" + Usuario + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:14pt; font-weight:bold;\">" + f_lote + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:14pt; font-weight:bold;\">" + fe_lote + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Linea </td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.1cm; margin-left: 0.3cm; vertical-align: middle; font-size:12pt; font-weight:bold;\">" + cantidad + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.0cm; vertical-align: middle; font-size:14pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.0cm; vertical-align: middle; font-size:14pt; font-weight:bold;\"></td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Tipo Caja </td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; margin-left: 0.3cm; vertical-align: middle; font-size:12pt; font-weight:bold;\">" + caja + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:8pt; font-weight:bold;\">Num Caja</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.2cm; vertical-align: middle; font-size:12pt; font-weight:bold;\">" + conteo + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:10pt; font-weight:bold;\">Codigo</td>" +
          "        <td colspan=\"2\" align=\"center\" style=\"width:50%; margin-top: 0.3cm; margin-left: 0.3cm; vertical-align: middle; font-size:10pt; font-weight:bold;\">Descripcion</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:10pt; font-weight:bold;\">Cantidad</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.3cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\"><tr>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:14pt; font-weight:bold;\">"+ codigo_item + "</td>" +
          "        <td colspan=\"2\" align=\"left\" style=\"width:50%; margin-left: 0.3cm; margin-top: 0.0cm; vertical-align: middle; white-space: pre-line; font-size:6.5pt; font-weight:bold;\">" + descripcion + "</td>" +
          "        <td align=\"center\" style=\"width:25%; margin-top: 0.3cm; vertical-align: middle; font-size:14pt; font-weight:bold;\">" + cantidad_item + "</td>" +
          "      </tr></table>" +
          "      </td></tr>" +

          "    </table>" +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaSasha", "Error: " + e.toString());
        throw e;
      }
    }

    /**
     * Genera un PDF de etiqueta Sasha (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaIdentificacionPT(datos) {
      try 
      {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

        var codigo       = safe(datos.codigo || "");
        var descripcion  = safe(datos.descripcion || datos.descripcion_item || "");
        var cantidadTarima = safe(datos.cantidadTarima || datos.cantidad_tarima || datos.cantidad || "");
        var empaque      = safe(datos.empaque || "");
        var entAlmacen   = safe(datos.entAlmacen || datos.ent_almacen || datos.entradaAlmacen || "");
        var proveedor    = safe(datos.proveedor || datos.provedor || "");
        var fecha        = safe(datos.fecha || datos.fecha_ent || "");

        var logoUrl = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=65702&c=11081497_SB1&h=9DOUTq4X8mOFRHfNYQlzI9fuJVbIGXSPCkihp14lqXsUmI4l";
        var FONDO = xmlEscape(logoUrl);

        var logoUrl2 = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=62715&c=11081497_SB1&h=xSoPGOAxDs79jDJH_66ytHevHM1_1K5Rx0xnT2BNu7wKwDkN";

        var LABEL_H = "21.59cm";
        var LABEL_W = "27.94cm";

        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; width: 100%; }" +
          "      .outer { width:" + LABEL_W + "; height:" + LABEL_H + "; border: 1.6pt solid #000; font-size:8pt; }" +
          "      .cell { border: 1pt solid #000; vertical-align: top; }" +
          "      .headerText { font-size: 8pt; font-weight: bold; text-align: center; line-height: 1.2; letter-spacing: 0.5pt; }" +
          "      .headerSub { font-size: 7pt; font-weight: bold; text-align: center; line-height: 1.2; margin-top: 2pt; letter-spacing: 0.3pt; }" +
          "      .label { font-size: 7pt; font-weight: bold; text-align: center; letter-spacing: 1.4pt; }" +
          "      .value { font-size: 8pt; font-weight: bold; padding: 3pt 4pt; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"279.4mm 215.9mm\" margin=\"0mm\" padding=\"0mm\">" +
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\">" +
          "        <tr>" +
          "        <td align=\"center\" style=\"width:85%; margin-left: 4.0cm; margin-top: 1.5cm; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;\">ZERTMAT INTERNACIONAL, S.A. DE C.V.</td>" +
          "        </tr>" +
          "        <tr>" +
          "        <td align=\"center\" style=\"width:85%; margin-left: 3.7cm; vertical-align:middle; text-align:center; font-size:13pt; font-weight:bold;\">IDENTIFICACION DE MATERIALES Y/O PRODUCTO</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.5cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\">" +
          "        <tr>" +
          "        <td align=\"left\" style=\"width:50%; margin-left: 0.9cm; margin-top: -1.5cm; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;\"><img src=\"" + xmlEscape(logoUrl2) + "\" style=\"max-width:70%; max-height:0.45cm;\"/></td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 5.5cm; margin-top: 1.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:98%; margin-left: 0.9cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:30%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">CÓDIGO</td>" +
          "        <td align=\"center\" style=\"width:70%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">DESCRIPCIÓN</td>" +
          "        </tr>" +
          "        <tr style=\"height: 4.5cm;\">" +
          "        <td align=\"center\" style=\"width:30%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:70%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 5.5cm; margin-top: 0.4cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:98%; margin-left: 0.9cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">CANTIDAD TARIMA</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:38%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">EMPAQUE</td>" +
          "        </tr>" +
          "        <tr style=\"height: 4.5cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:38%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +

          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 4.0cm; margin-top: 0.4cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:98%; margin-left: 0.9cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">ENT DE ALMACEN</td>" +
          "        <td align=\"center\" style=\"width:38%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">PROVEEDOR</td>" +
          "        <td align=\"center\" style=\"width:26%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">FECHA</td>" +
          "        </tr>" +
          "        <tr style=\"height: 3.0cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:38%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:26%; border: 1pt solid #000; border-left: none; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +


          "    </table>" +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaIdentificacionPT", "Error: " + e.toString());
        throw e;
      }
    }

    /**
     * Etiqueta misceláneos (recepción de ítems). Usa datos.lineas para repetir una hoja por línea (<pbr/> entre páginas).
     */
    function EtiquetaMiscelaneos(datos) {
      try 
      {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

        var lineas = datos.lineas;
        if (!lineas || lineas.length === 0) {
          lineas = [datos];
        }

        var logoUrl2 = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=62715&c=11081497_SB1&h=xSoPGOAxDs79jDJH_66ytHevHM1_1K5Rx0xnT2BNu7wKwDkN";
        var logoUrl2 = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=67107&c=11081497_SB1&h=xCtoNC3x6O1w0garQNNQ5HeqJgdtXEIv8edN85kYL54ZUkf8";

        var LABEL_H = "10.00cm";
        var LABEL_W = "15.00cm";

        function tablaUnaEtiqueta(row) {
          var item         = safe(row.codigo || "");
          var descripcion  = safe(row.descripcion || "");
          var cantidad     = safe(row.quantity || "");
          var cliente      = safe(row.cliente || "");
          var fecha        = safe(row.fecha  || "");
          var unidad       = safe(row.unidad || "");
          var usuario      = safe(row.solicitante || "");
          var recepcion    = safe(row.recepcion || "");
          var pedido       = safe(row.pedido  || "");
          var descFontSize = String(row.descripcion || "").trim().length > 45 ? "6.5pt" : "9pt";

          return (
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +

          "      <tr style=\"height: 1.3cm; margin-top: 0.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.3cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; vertical-align:middle; text-align:center;\"><img src=\"" + xmlEscape(logoUrl2) + "\" width=\"120\" height=\"28\" /></td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:64%; border: 1pt solid #000;  border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">ZERMAT INTERNACIONAL, S.A. DE C.V.</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" colspan=\"3\" style=\"width:100%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">" + cliente + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +


          "      <tr style=\"height: 1.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.2cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">ARTICULO</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:64%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">DESCRIPCION</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.2cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">" + item + "</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:64%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:" + descFontSize + "; font-weight:bold;\">" + descripcion + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.2cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">CANTIDAD</td>" +
          "        <td align=\"center\" style=\"width:38%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">UDM</td>" +
          "        <td align=\"center\" style=\"width:26%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">SOLICITANTE</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.2cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + cantidad + "</td>" +
          "        <td align=\"center\" style=\"width:38%; border: 1pt solid #000; border-left: none; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + unidad + "</td>" +
          "        <td align=\"center\" style=\"width:26%; border: 1pt solid #000; border-left: none; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + usuario +"</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.2cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">RECEPCION</td>" +
          "        <td align=\"center\" style=\"width:38%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">O.C.</td>" +
          "        <td align=\"center\" style=\"width:26%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">FECHA INGRESO</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.2cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + recepcion + "</td>" +
          "        <td align=\"center\" style=\"width:38%; border: 1pt solid #000; border-left: none; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + pedido + "</td>" +
          "        <td align=\"center\" style=\"width:26%; border: 1pt solid #000; border-left: none; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + fecha + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "    </table>"
          );
        }

        var bloquesPdf = [];
        for (var li = 0; li < lineas.length; li++) {
          bloquesPdf.push(tablaUnaEtiqueta(lineas[li]));
          if (li < lineas.length - 1) {
            bloquesPdf.push("<pbr/>");
          }
        }

        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; width: 100%; }" +
          "      .outer { width:" + LABEL_W + "; height:" + LABEL_H + "; border: 1.6pt solid #000; font-size:8pt; }" +
          "      .cell { border: 1pt solid #000; vertical-align: top; }" +
          "      .headerText { font-size: 8pt; font-weight: bold; text-align: center; line-height: 1.2; letter-spacing: 0.5pt; }" +
          "      .headerSub { font-size: 7pt; font-weight: bold; text-align: center; line-height: 1.2; margin-top: 2pt; letter-spacing: 0.3pt; }" +
          "      .label { font-size: 7pt; font-weight: bold; text-align: center; letter-spacing: 1.4pt; }" +
          "      .value { font-size: 8pt; font-weight: bold; padding: 3pt 4pt; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
          bloquesPdf.join("") +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaMiscelaneos", "Error: " + e.toString());
        throw e;
      }
    }

    /**
     * Genera un PDF de etiqueta Sasha (basada en EtiquetaSantory).
     * Misma estructura: fondo opcional, fecha, marca, modelo, orden de compra, cantidad, prepack, temporada, # de caja.
     * Retorna HTML/BFO listo para render.create().templateContent.
     */
    function EtiquetaIdentificacionMateria(datos) {
      try 
      {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

        var codigo       = safe(datos.codigo || "");
        var descripcion  = safe(datos.descripcion || datos.descripcion_item || "");
        var cantidadTarima = safe(datos.cantidadTarima || datos.cantidad_tarima || datos.cantidad || "");
        var empaque      = safe(datos.empaque || "");
        var entAlmacen   = safe(datos.entAlmacen || datos.ent_almacen || datos.entradaAlmacen || "");
        var proveedor    = safe(datos.proveedor || datos.provedor || "");
        var fecha        = safe(datos.fecha || datos.fecha_ent || "");
        var sku = "200001933841";
        var logoUrl2 = "https://11081497-sb1.app.netsuite.com/core/media/media.nl?id=62715&c=11081497_SB1&h=xSoPGOAxDs79jDJH_66ytHevHM1_1K5Rx0xnT2BNu7wKwDkN";

        var barcodeSku = sku
        ? '<barcode codetype="code128" showtext="false" textfont="Helvetica" fontsize="6" bar-width="1.0pt" bar-height="8pt" value="' + sku + '"/>'
        : '&nbsp;';

        var LABEL_H = "10.00cm";
        var LABEL_W = "15.00cm";

        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; width: 100%; }" +
          "      .outer { width:" + LABEL_W + "; height:" + LABEL_H + "; border: 1.6pt solid #000; font-size:8pt; }" +
          "      .cell { border: 1pt solid #000; vertical-align: top; }" +
          "      .headerText { font-size: 8pt; font-weight: bold; text-align: center; line-height: 1.2; letter-spacing: 0.5pt; }" +
          "      .headerSub { font-size: 7pt; font-weight: bold; text-align: center; line-height: 1.2; margin-top: 2pt; letter-spacing: 0.3pt; }" +
          "      .label { font-size: 7pt; font-weight: bold; text-align: center; letter-spacing: 1.4pt; }" +
          "      .value { font-size: 8pt; font-weight: bold; padding: 3pt 4pt; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"150mm 100mm\" margin=\"0mm\" padding=\"0mm\">" +
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; table-layout: fixed; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +

          "      <tr style=\"height: 1.3cm; margin-top: 0.2cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.3cm;\">" +
          "        <td align=\"center\" style=\"width:36%; border: 1pt solid #000; vertical-align:middle; text-align:center;\"><img src=\"" + xmlEscape(logoUrl2) + "\" width=\"120\" height=\"28\" /></td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:64%; border: 1pt solid #000;  border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">" + barcodeSku + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 0.8cm;\">" +
          "        <td align=\"center\" colspan=\"3\" style=\"width:75%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">IDENTIFICACION DE MATERIA PRIMA/SEMIS</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">200 001933841</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.7cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 0.7cm;\">" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Recepcion</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Fecha Recepcion</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:50%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Lote Proveedor</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">178459</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">06-MAY-25</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:50%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">0010700088</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Proveedor</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:7pt; font-weight:bold; word-break: break-all;\">SYMRISES S. DE R.L. DE C.V.</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Caducidad</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">ABR-26</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Fecha Fabricacion</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">12-ABR-25</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">OTC</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 1.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Tipo Caja</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">PORRON</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Num. Caja</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">1 De 2</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.7cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 0.7cm;\">" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Código</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:50%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Descripción</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Cantidad</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 2.0cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.1cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" rowspan=\"2\" style=\"width:25%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;\">01595</td>" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:50%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">BEL MX049637 JAZMIN INDIA/217817</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\"><span style=\"font-size:14pt;\">20 </span><span style=\"font-size:10pt;\">Kg</span> </td>" +
          "        </tr>" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" colspan=\"2\" style=\"width:50%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">CUARENTENA</td>" +
          "        <td align=\"center\" style=\"width:25%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">14-B-03 19.728</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +



          "    </table>" +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaIdentificacionPT", "Error: " + e.toString());
        throw e;
      }
    }

    /**
     * Identificación de materiales (recepción). datos.lineas: una hoja Letter por línea (<pbr/> entre páginas).
     */
    function EtiquetaIdentificacionMateriales(datos) {
      try 
      {
        function safe(v) { return xmlEscape(((v ?? "") + "").trim()); }

        /** Formato etiqueta: día-mes-año (ej. 8-ENE-26); mes abreviado en español. */
        function formatFechaIdentificacionMateriales(val) {
          if (val === undefined || val === null || val === '') {
            return '';
          }
          var s = String(val).trim();
          var parts = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
          var d;
          if (parts) {
            d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
          } else {
            var slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
            if (slash) {
              d = new Date(Number(slash[3]), Number(slash[2]) - 1, Number(slash[1]));
            } else {
              d = new Date(s);
            }
          }
          if (isNaN(d.getTime())) {
            return s;
          }
          var mons = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
          return d.getDate() + '-' + mons[d.getMonth()] + '-' + String(d.getFullYear()).slice(-2);
        }

        var lineas = datos.lineas;
        if (!lineas || lineas.length === 0) {
          lineas = [datos];
        }

        var LABEL_H = "21.59cm";
        var LABEL_W = "27.94cm";

        function formatStockQty(val) {
          if (val === undefined || val === null || val === '') {
            return '0';
          }
          var n = Number(val);
          return isNaN(n) ? '0' : String(n);
        }

        /** Stock por ubicación desde InventoryItemLocations (REG/CNV/PT/COMP). */
        function obtenerStockPorUbicacion(itemId) {
          var vacio = { stock_reg: '0', stock_cnv: '0', stock_pt: '0', stock_comp: '0' };
          if (itemId === undefined || itemId === null || itemId === '') {
            return vacio;
          }
          var numericItem = Number(itemId);
          if (isNaN(numericItem)) {
            return vacio;
          }
          try {
            var sql =
              'SELECT ' +
              '  SUM(CASE WHEN location = 37 THEN NVL(quantityonhand, 0) ELSE 0 END) AS incentivos, ' +
              '  SUM(CASE WHEN location = 34 THEN NVL(quantityonhand, 0) ELSE 0 END) AS surtido, ' +
              '  SUM(CASE WHEN location = 33 THEN NVL(quantityonhand, 0) ELSE 0 END) AS cdzi, ' +
              '  SUM(CASE WHEN location = 8 THEN NVL(quantityonhand, 0) ELSE 0 END) AS componentes ' +
              'FROM InventoryItemLocations ' +
              'WHERE item = ? ' +
              'AND location IN (37, 34, 33, 8)';

            var mapped = query.runSuiteQL({ query: sql, params: [numericItem] }).asMappedResults() || [];
            if (!mapped.length) {
              return vacio;
            }
            var rowStock = mapped[0];
            return {
              stock_reg: formatStockQty(rowStock.incentivos),
              stock_cnv: formatStockQty(rowStock.surtido),
              stock_pt: formatStockQty(rowStock.cdzi),
              stock_comp: formatStockQty(rowStock.componentes)
            };
          } catch (stockErr) {
            log.error('EtiquetaIdentificacionMateriales - stock', stockErr.toString());
            return vacio;
          }
        }

        function tablaUnaEtiquetaIdentificacionMateriales(row) {

          //log.error('EtiquetaIdentificacionMateriales - row', row);

          var item         = safe(row.codigo || "");
          var descripcion  = safe(row.descripcion || "");
          var cliente      = safe(row.cliente || "");
          var fecha        = safe(formatFechaIdentificacionMateriales(row.fecha));
          var estatus      = safe(row.estatus || "");
          var recepcion    = safe(row.recepcion || "");
          var itemId       = row.itemid;
          var stock        = obtenerStockPorUbicacion(itemId);
          var stock_reg    = safe(stock.stock_reg);
          var stock_cnv    = safe(stock.stock_cnv);
          var stock_pt     = safe(stock.stock_pt);
          var stock_comp   = safe(stock.stock_comp);

          return (
          "    <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:" + LABEL_W + "; height:" + LABEL_H + "; table-layout: fixed; border: 2pt solid #000; border-collapse: collapse; font-size: 8pt;\">" +


          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-top: 1.0cm; margin-left: 1.0cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"left\" colspan=\"3\" style=\"width:100%; margin-left: 3.0cm; vertical-align:middle; text-align:center; font-size:16pt; \">" + cliente + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-top: 0.5cm; margin-left: 1.0cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"left\" colspan=\"3\" style=\"width:100%; margin-left: 6.0cm; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">" + descripcion + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-top: 0.5cm; margin-left: 1.0cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"left\" colspan=\"3\" style=\"width:100%; margin-left: 1.0cm; vertical-align:middle; text-align:center; font-size:22pt; \">"+ item + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +
         



          "      <tr style=\"height: 4.0cm; margin-top: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 1.0cm;\">" +
          "        <tr style=\"height: 4.0cm;\">" +

          "        <td align=\"center\" style=\"width:20%; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">"+
          "          <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:100%;\">" +
          "            <tr style=\"height: 0.8cm;\">" +
          "              <td align=\"center\" style=\"width:33%; border: 1pt solid #000; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">REG</td>" +
          "              <td colspan=\"2\" align=\"center\" style=\"width:67%; vertical-align:middle; text-align:left; font-size:18pt; font-weight:bold;\">0</td>" +
          "            </tr>" +
          "            <tr style=\"height: 0.8cm;\">" +
          "              <td align=\"center\" style=\"width:33%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">" + stock_reg + "</td>" +
          "              <td colspan=\"2\" align=\"left\" style=\"width:67%; margin-left: 0.3cm; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\">Stock :</td>" +
          "            </tr>" +
          "            <tr style=\"height: 0.8cm;\">" +
          "              <td align=\"center\" style=\"width:33%; border: 1pt solid #000; vertical-align:middle; border-top: none; text-align:center; font-size:10pt; font-weight:bold;\">CNV</td>" +
          "              <td align=\"center\" style=\"width:33%; border: 1pt solid #000; vertical-align:middle; border-left: none; text-align:center; font-size:10pt; font-weight:bold;\">PT</td>" +
          "              <td align=\"center\" style=\"width:34%; border: 1pt solid #000; vertical-align:middle; border-left: none; text-align:center; font-size:10pt; font-weight:bold;\">COMP</td>" +
          "            </tr>" +

          "            <tr style=\"height: 0.8cm;\">" +
          "              <td align=\"center\" style=\"width:33%; border: 1pt solid #000; border-top: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">" + stock_cnv + "</td>" +
          "              <td align=\"center\" style=\"width:33%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">" + stock_pt + "</td>" +
          "              <td align=\"center\" style=\"width:34%; border: 1pt solid #000; border-top: none; border-left: none; vertical-align:middle; text-align:center; font-size:14pt; font-weight:bold;\">" + stock_comp + "</td>" +
          "            </tr>" +

          "            <tr style=\"height: 0.8cm;\">" +
          "              <td align=\"left\" colspan=\"2\" style=\"width:100%; vertical-align:middle; text-align:center; font-size:12pt; font-weight:bold;\">Lote Prov: 0</td>" +
          "            </tr>" +
          "          </table>" +
          "        </td>" +

          "        <td align=\"center\" style=\"width:40%; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\"></td>"+
          "        <td align=\"center\" style=\"width:40%; vertical-align:middle; text-align:center; font-size:10pt; font-weight:bold;\"></td>"+


          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +


          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-top: 0.8cm; margin-left: 1.0cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:20%; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;\">" + recepcion + "</td>" +
          "        <td align=\"center\" style=\"width:40%; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\">CUARENTENA</td>" +
          "        <td align=\"left\" style=\"width:40%; vertical-align:middle; text-align:left; font-size:16pt; font-weight:bold;\">" + fecha + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.5cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:20%; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:40%; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        <td align=\"left\" style=\"width:40%; vertical-align:middle; text-align:left; font-size:12pt; font-weight:bold;\">Status : " + estatus + "</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +

          "      <tr style=\"height: 0.8cm;\"><td>" +
          "        <table cellspacing=\"0\" cellpadding=\"0\" style=\"width:99%; margin-left: 0.5cm;\">" +
          "        <tr style=\"height: 1.0cm;\">" +
          "        <td align=\"center\" style=\"width:20%; vertical-align:middle; text-align:center; font-size:18pt; font-weight:bold;\"></td>" +
          "        <td align=\"center\" style=\"width:40%; vertical-align:middle; text-align:center; font-size:16pt; font-weight:bold;\"></td>" +
          "        <td align=\"left\" style=\"width:40%; vertical-align:middle; text-align:left; font-size:12pt; font-weight:bold;\">FT01-PGOPE-07 REV.01</td>" +
          "        </tr>" +
          "      </table>" +
          "      </td></tr>" +



          "    </table>"
          );
        }

        var bloquesPdfIdMat = [];
        for (var liIm = 0; liIm < lineas.length; liIm++) {
          bloquesPdfIdMat.push(tablaUnaEtiquetaIdentificacionMateriales(lineas[liIm]));
          if (liIm < lineas.length - 1) {
            bloquesPdfIdMat.push("<pbr/>");
          }
        }

        return (
          '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">' +
          "<pdf>" +
          "  <head>" +
          "    <style type=\"text/css\">" +
          "      @page { size: " + LABEL_W + " " + LABEL_H + "; margin: 0; }" +
          "      body { margin: 0; padding: 0; font-family: Helvetica, Arial, sans-serif; }" +
          "      table { border-collapse: collapse; table-layout: fixed; width: 100%; }" +
          "      .outer { width:" + LABEL_W + "; height:" + LABEL_H + "; border: 1.6pt solid #000; font-size:8pt; }" +
          "      .cell { border: 1pt solid #000; vertical-align: top; }" +
          "      .headerText { font-size: 8pt; font-weight: bold; text-align: center; line-height: 1.2; letter-spacing: 0.5pt; }" +
          "      .headerSub { font-size: 7pt; font-weight: bold; text-align: center; line-height: 1.2; margin-top: 2pt; letter-spacing: 0.3pt; }" +
          "      .label { font-size: 7pt; font-weight: bold; text-align: center; letter-spacing: 1.4pt; }" +
          "      .value { font-size: 8pt; font-weight: bold; padding: 3pt 4pt; }" +
          "    </style>" +
          "  </head>" +
          "  <body size=\"279.4mm 215.9mm\" margin=\"0mm\" padding=\"0mm\">" +
          bloquesPdfIdMat.join("") +
          "  </body>" +
          "</pdf>"
        );
      } catch (e) {
        log.error("EtiquetaIdentificacionMateriales", "Error: " + e.toString());
        throw e;
      }
    }

       
    /**
     * Genera el HTML completo con Bootstrap 5 mejorado para el campo INLINEHTML
     */
    function generarHTMLContenido() {
        try {
            var areas = getAreasFromList();
            var areasOptions = '';
            
            areas.forEach(function(area) {
                areasOptions += '<option value="' + area.id + '">' + area.name.replace(/"/g, '&quot;') + '</option>';
            });

            var html = '<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">' +
                '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.0/font/bootstrap-icons.css">' +
                '<style>' +
                '  #moduloImpresionContainer { width: 100%; padding: 15px 20px; margin: 0; }' +
                '  .form-section { margin-bottom: 20px; }' +
                '  .form-label { font-weight: 600; color: #495057; margin-bottom: 0.5rem; font-size: 0.95rem; }' +
                '  .form-select { transition: all 0.3s ease; }' +
                '  .form-select:focus { border-color: #667eea; box-shadow: 0 0 0 0.2rem rgba(102, 126, 234, 0.25); }' +
                '  .form-select:disabled { background-color: #e9ecef; opacity: 0.6; cursor: not-allowed; }' +
                '  .form-text { font-size: 0.875rem; color: #6c757d; margin-top: 0.25rem; }' +
                '  .descripcion-label { font-size: 0.9rem; color: #495057; line-height: 1.5; margin-top: 0.5rem; padding: 0; border: none; background: none; font-weight: normal; }' +
                '  .btn-print { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border: none; padding: 0.75rem 2rem; font-weight: 600; transition: all 0.3s ease; }' +
                '  .btn-print:hover { transform: translateY(-2px); box-shadow: 0 0.5rem 1rem rgba(102, 126, 234, 0.4); }' +
                '  .btn-print:active { transform: translateY(0); }' +
                '  .btn-print:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }' +
                '  .btn-secondary { padding: 0.75rem 1.5rem; font-weight: 600; transition: all 0.3s ease; }' +
                '  .btn-secondary:hover { transform: translateY(-2px); box-shadow: 0 0.25rem 0.5rem rgba(0, 0, 0, 0.2); }' +
                '  .gap-2 { gap: 0.5rem; }' +
                '  .fade-in { animation: fadeIn 0.3s ease-in; }' +
                '  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }' +
                '  .field-group { display: flex; flex-direction: column; }' +
                '  .field-group-row { display: flex; gap: 20px; align-items: flex-start; }' +
                '  .field-group-row > div { flex: 1; }' +
                '  @media (max-width: 768px) { .field-group-row { flex-direction: column; } }' +
                '</style>' +
                '<div id="moduloImpresionContainer">' +
                '<h2 style="margin-bottom: 20px; font-size: 1.5rem; font-weight: 600;">Impresión de Etiquetas</h2>' +
                '<form id="formImpresion">' +
                '<div class="form-section">' +
                '<div class="field-group-row">' +
                '<div class="field-group">' +
                '<label for="selectArea" class="form-label">Área <span class="text-danger">*</span></label>' +
                '<select id="selectArea" class="form-select" required>' +
                '<option value="">-- Seleccione un Área --</option>' +
                areasOptions +
                '</select>' +
                '<div class="form-text">Seleccione el área de trabajo correspondiente</div>' +
                '</div>' +
                '<div class="field-group">' +
                '<label for="selectEtiqueta" class="form-label">Etiqueta <span class="text-danger">*</span></label>' +
                '<select id="selectEtiqueta" class="form-select" required disabled>' +
                '<option value="">-- Seleccione primero un Área --</option>' +
                '</select>' +
                '<div class="form-text">Seleccione la etiqueta que desea imprimir</div>' +
                '<div id="containerDescripcion"></div>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '<div class="form-section">' +
                '<div class="d-flex justify-content-start gap-2">' +
                '<button type="button" id="btnBuscar" class="btn btn-primary" disabled>' +
                '<i class="bi bi-search me-2"></i>Buscar' +
                '</button>' +
                '<button type="button" id="btnLimpiar" class="btn btn-secondary">' +
                '<i class="bi bi-arrow-counterclockwise me-2"></i>Limpiar Filtros' +
                '</button>' +
                '</div>' +
                '</div>' +
                '<div style="height: 1cm; margin: 10px 0;"></div>' +
                '<div class="form-section">' +
                '<div class="d-flex justify-content-end">' +
                '<button type="button" id="btnImprimir" class="btn btn-print text-white" disabled>' +
                '<i class="bi bi-printer-fill me-2"></i>Imprimir Etiqueta' +
                '</button>' +
                '</div>' +
                '</div>' +
                '<div id="containerResultados" class="mt-3"></div>' +
                '</form>' +
                '</div>' +
                '<div class="modal fade" id="modalDatosEtiqueta" tabindex="-1">' +
                '<div class="modal-dialog">' +
                '<div class="modal-content">' +
                '<div class="modal-header">' +
                '<h5 class="modal-title">Datos de la Etiqueta de Aprobación</h5>' +
                '<button type="button" class="btn-close" data-bs-dismiss="modal"></button>' +
                '</div>' +
                '<div class="modal-body">' +
                '<form id="formDatosEtiqueta">' +
                '<div class="mb-3">' +
                '<label for="inputFecha" class="form-label">Fecha</label>' +
                '<input type="date" class="form-control" id="inputFecha" required>' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputCodigo" class="form-label">Código</label>' +
                '<input type="text" class="form-control" id="inputCodigo">' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputCantidad" class="form-label">Cantidad</label>' +
                '<input type="text" class="form-control" id="inputCantidad">' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputLote" class="form-label">Lote</label>' +
                '<input type="text" class="form-control" id="inputLote">' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputRetenciones" class="form-label">Retenciones</label>' +
                '<input type="text" class="form-control" id="inputRetenciones">' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputResponsable" class="form-label">Responsable del Dictamen</label>' +
                '<input type="text" class="form-control" id="inputResponsable">' +
                '</div>' +
                '</form>' +
                '</div>' +
                '<div class="modal-footer">' +
                '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>' +
                '<button type="button" class="btn btn-primary" id="btnGenerarEtiqueta">Generar Etiqueta</button>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '<div class="modal fade" id="modalDatosEtiquetaRechazo" tabindex="-1">' +
                '<div class="modal-dialog modal-lg">' +
                '<div class="modal-content">' +
                '<div class="modal-header">' +
                '<h5 class="modal-title">Datos de la Etiqueta de Rechazo</h5>' +
                '<button type="button" class="btn-close" data-bs-dismiss="modal"></button>' +
                '</div>' +
                '<div class="modal-body">' +
                '<form id="formDatosEtiquetaRechazo">' +
                '<div class="row">' +
                '<div class="col-md-6 mb-3">' +
                '<label for="inputFolioRechazo" class="form-label">Folio</label>' +
                '<input type="text" class="form-control" id="inputFolioRechazo">' +
                '</div>' +
                '<div class="col-md-6 mb-3">' +
                '<label for="inputFechaRechazo" class="form-label">Fecha</label>' +
                '<input type="date" class="form-control" id="inputFechaRechazo" required>' +
                '</div>' +
                '</div>' +
                '<div class="row">' +
                '<div class="col-md-6 mb-3">' +
                '<label for="inputCodigoRechazo" class="form-label">Código</label>' +
                '<input type="text" class="form-control" id="inputCodigoRechazo">' +
                '</div>' +
                '<div class="col-md-6 mb-3">' +
                '<label for="inputProveedorRechazo" class="form-label">Proveedor</label>' +
                '<input type="text" class="form-control" id="inputProveedorRechazo">' +
                '</div>' +
                '</div>' +
                '<div class="row">' +
                '<div class="col-md-6 mb-3">' +
                '<label for="inputRecepcionRechazo" class="form-label">Recepción</label>' +
                '<input type="text" class="form-control" id="inputRecepcionRechazo">' +
                '</div>' +
                '<div class="col-md-6 mb-3">' +
                '<label for="inputLoteRechazo" class="form-label">Lote</label>' +
                '<input type="text" class="form-control" id="inputLoteRechazo">' +
                '</div>' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputDescripcionRechazo" class="form-label">Descripción</label>' +
                '<input type="text" class="form-control" id="inputDescripcionRechazo">' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputCantidadRechazada" class="form-label">Cantidad Rechazada</label>' +
                '<input type="text" class="form-control" id="inputCantidadRechazada">' +
                '</div>' +
                '<div class="mb-3">' +
                '<label for="inputComentariosRechazo" class="form-label">Comentarios</label>' +
                '<textarea class="form-control" id="inputComentariosRechazo" rows="3"></textarea>' +
                '</div>' +
                '</form>' +
                '</div>' +
                '<div class="modal-footer">' +
                '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>' +
                '<button type="button" class="btn btn-primary" id="btnGenerarEtiquetaRechazo">Generar Etiqueta</button>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>' +
                '<script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>' +
                '<script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>' +
                '<script type="text/javascript">' +
                'var suiteletUrl = "https://11081497-sb1.app.netsuite.com/app/site/hosting/scriptlet.nl?script=3420&deploy=1"; ' +
                'function callSuitelet(action, params, callback) {' +
                '  var formData = new FormData();' +
                '  formData.append("action", action);' +
                '  if (params) {' +
                '    for (var key in params) {' +
                '      if (params.hasOwnProperty(key)) {' +
                '        formData.append(key, params[key]);' +
                '      }' +
                '    }' +
                '  } ' +
                '  fetch(suiteletUrl, { method: "POST", body: formData })' +
                '    .then(function(response) { return response.text(); })' +
                '    .then(function(responseText) {' +
                '      try { callback(JSON.parse(responseText)); }' +
                '      catch(e) { callback({ success: false, error: e.toString() }); }' +
                '    })' +
                '    .catch(function(error) { callback({ success: false, error: error.toString() }); });' +
                '}' +
                'function initModulo() {' +
                '  var selectArea = document.getElementById("selectArea");' +
                '  var selectEtiqueta = document.getElementById("selectEtiqueta");' +
                '  var containerDescripcion = document.getElementById("containerDescripcion");' +
                '  var btnImprimir = document.getElementById("btnImprimir");' +
                '  if (!selectArea || !selectEtiqueta || !containerDescripcion || !btnImprimir) {' +
                '    setTimeout(initModulo, 100);' +
                '    return;' +
                '  }' +
                '  function eliminarLabelDescripcion() {' +
                '    if (containerDescripcion) {' +
                '      containerDescripcion.innerHTML = "";' +
                '    }' +
                '  }' +
                '  function crearLabelDescripcion(texto) {' +
                '    eliminarLabelDescripcion();' +
                '    if (containerDescripcion && texto) {' +
                '      var label = document.createElement("div");' +
                '      label.className = "descripcion-label fade-in";' +
                '      label.textContent = texto;' +
                '      containerDescripcion.appendChild(label);' +
                '    }' +
                '  }' +
                '  selectArea.onchange = function() {' +
                '    var areaId = this.value;' +
                '    selectEtiqueta.innerHTML = "";' +
                '    var opt = document.createElement("option");' +
                '    opt.value = "";' +
                '    opt.text = "-- Cargando... --";' +
                '    selectEtiqueta.appendChild(opt);' +
                '    selectEtiqueta.disabled = true;' +
                '    eliminarLabelDescripcion();' +
                '    btnImprimir.disabled = true;' +
                '    btnBuscar.disabled = true;' +
                '    if (containerResultados) containerResultados.innerHTML = "";' +
                '    if (areaId) {' +
                '      callSuitelet("getEtiquetas", { areaId: areaId }, function(response) {' +
                '        selectEtiqueta.innerHTML = "";' +
                '        var defOpt = document.createElement("option");' +
                '        defOpt.value = "";' +
                '        defOpt.text = "-- Seleccione una Etiqueta --";' +
                '        selectEtiqueta.appendChild(defOpt);' +
                '        if (response.success && response.etiquetas) {' +
                '          for (var i = 0; i < response.etiquetas.length; i++) {' +
                '            var option = document.createElement("option");' +
                '            option.value = response.etiquetas[i].id;' +
                '            option.text = response.etiquetas[i].name;' +
                '            selectEtiqueta.appendChild(option);' +
                '          }' +
                '          selectEtiqueta.disabled = false;' +
                '        }' +
                '      });' +
                '    }' +
                '  };' +
                '  selectEtiqueta.onchange = function() {' +
                '    var areaId = selectArea.value;' +
                '    var etiquetaTexto = this.options[this.selectedIndex].text;' +
                '    if (areaId && etiquetaTexto && etiquetaTexto !== "-- Seleccione una Etiqueta --") {' +
                '      crearLabelDescripcion("Cargando descripción...");' +
                '      callSuitelet("getDescripcion", { areaId: areaId, etiquetaTexto: etiquetaTexto }, function(response) {' +
                '        if (response.success && response.descripcion) {' +
                '          crearLabelDescripcion(response.descripcion);' +
                '          btnImprimir.disabled = false;' +
                '          var areaTexto = selectArea.options[selectArea.selectedIndex] ? selectArea.options[selectArea.selectedIndex].text : "";' +
                '          var esAprobacionRechazo = etiquetaTexto === "Etiqueta de Aprobación" || etiquetaTexto === "Etiqueta de Rechazo";' +
                '          var esDistribucionTicket = areaTexto === "Distribución" && (etiquetaTexto === "Ticket caja" || etiquetaTexto === "Ticket parcial");' +
                '          var esMiscRecepcion = areaTexto === "Recepción Componentes" && etiquetaTexto === "ZMT_IMPRESION_ETIQUETA_MISCELANEOS";' +
                '          var esIdentMaterialesRecepcion = areaTexto === "Recepción Componentes" && etiquetaTexto === "Etiqueta de Identificación Materiales";' +
                '          btnBuscar.disabled = !(esAprobacionRechazo || esDistribucionTicket || esMiscRecepcion || esIdentMaterialesRecepcion);' +
                '        } else {' +
                '          eliminarLabelDescripcion();' +
                '          btnImprimir.disabled = true;' +
                '          btnBuscar.disabled = true;' +
                '        }' +
                '      });' +
                '    } else {' +
                '      eliminarLabelDescripcion();' +
                '      btnImprimir.disabled = true;' +
                '      btnBuscar.disabled = true;' +
                '      if (containerResultados) containerResultados.innerHTML = "";' +
                '    }' +
                '  };' +
                '  btnBuscar.onclick = function() {' +
                '    try {' +
                '      var areaId = selectArea.value;' +
                '      var etiquetaTexto = selectEtiqueta.options[selectEtiqueta.selectedIndex] ? selectEtiqueta.options[selectEtiqueta.selectedIndex].text : "";' +
                '      if (!areaId || !etiquetaTexto || etiquetaTexto === "-- Seleccione una Etiqueta --") {' +
                '        alert("Por favor, seleccione un Área y una Etiqueta");' +
                '        return;' +
                '      }' +
                '      btnBuscar.disabled = true;' +
                '      if (containerResultados) {' +
                '        var divLoading = document.createElement("div");' +
                '        divLoading.className = "text-center p-3";' +
                '        var divSpinner = document.createElement("div");' +
                '        divSpinner.className = "spinner-border text-primary";' +
                '        divSpinner.setAttribute("role", "status");' +
                '        var spanHidden = document.createElement("span");' +
                '        spanHidden.className = "visually-hidden";' +
                '        spanHidden.textContent = "Buscando...";' +
                '        divSpinner.appendChild(spanHidden);' +
                '        var pLoading = document.createElement("p");' +
                '        pLoading.className = "mt-2";' +
                '        pLoading.textContent = "Buscando resultados...";' +
                '        divLoading.appendChild(divSpinner);' +
                '        divLoading.appendChild(pLoading);' +
                '        containerResultados.innerHTML = "";' +
                '        containerResultados.appendChild(divLoading);' +
                '      }' +
                '      var areaTextoBuscar = selectArea.options[selectArea.selectedIndex] ? selectArea.options[selectArea.selectedIndex].text : "";' +
                '      callSuitelet("buscar", { areaId: areaId, etiquetaTexto: etiquetaTexto, areaTexto: areaTextoBuscar }, function(response) {' +
                '        btnBuscar.disabled = false;' +
                '        if (response.success && response.tablaHTML) {' +
                '          if (containerResultados) {' +
                '            containerResultados.innerHTML = response.tablaHTML;' +
                '            inicializarCheckboxes(response.resultados);' +
                '          }' +
                '        } else {' +
                '          if (containerResultados) {' +
                '            var divError = document.createElement("div");' +
                '            divError.className = "alert alert-warning mt-3";' +
                '            divError.textContent = "No se encontraron resultados o hubo un error en la búsqueda.";' +
                '            containerResultados.innerHTML = "";' +
                '            containerResultados.appendChild(divError);' +
                '          }' +
                '        }' +
                '      });' +
                '    } catch (e) {' +
                '      console.error("Error en btnBuscar.onclick:", e);' +
                '      btnBuscar.disabled = false;' +
                '      alert("Error al realizar la búsqueda: " + e.toString());' +
                '    }' +
                '  };' +
                '  function llenarFormularioDesdeResultado(resultado, tipo, etiquetaTexto) {' +
                '    try {' +
                '      if (tipo === "aprobacion") {' +
                '        var modal = new bootstrap.Modal(document.getElementById("modalDatosEtiqueta"));' +
                '        var fechaInput = document.getElementById("inputFecha");' +
                '        var codigoInput = document.getElementById("inputCodigo");' +
                '        var cantidadInput = document.getElementById("inputCantidad");' +
                '        var loteInput = document.getElementById("inputLote");' +
                '        var retencionesInput = document.getElementById("inputRetenciones");' +
                '        var responsableInput = document.getElementById("inputResponsable");' +
                '        if (fechaInput && resultado.fecha) {' +
                '          var fecha = new Date(resultado.fecha);' +
                '          if (!isNaN(fecha.getTime())) {' +
                '            fechaInput.value = fecha.toISOString().split("T")[0];' +
                '          }' +
                '        }' +
                '        if (codigoInput) codigoInput.value = (resultado.codigo || resultado.articulo || "");' +
                '        if (cantidadInput) cantidadInput.value = (resultado.cantidad || resultado.ejecucion || "");' +
                '        if (loteInput) loteInput.value = resultado.lote || "";' +
                '        if (retencionesInput) retencionesInput.value = resultado.retenciones || "";' +
                '        if (responsableInput) responsableInput.value = resultado.responsable || "";' +
                '        modal.show();' +
                '      } else if (tipo === "rechazo") {' +
                '        var modal = new bootstrap.Modal(document.getElementById("modalDatosEtiquetaRechazo"));' +
                '        var folioInput = document.getElementById("inputFolioRechazo");' +
                '        var fechaInput = document.getElementById("inputFechaRechazo");' +
                '        var codigoInput = document.getElementById("inputCodigoRechazo");' +
                '        var proveedorInput = document.getElementById("inputProveedorRechazo");' +
                '        var recepcionInput = document.getElementById("inputRecepcionRechazo");' +
                '        var loteInput = document.getElementById("inputLoteRechazo");' +
                '        var descripcionInput = document.getElementById("inputDescripcionRechazo");' +
                '        var cantidadRechazadaInput = document.getElementById("inputCantidadRechazada");' +
                '        if (folioInput) folioInput.value = (resultado.folio || resultado.orden || "");' +
                '        if (fechaInput && resultado.fecha) {' +
                '          var fecha = new Date(resultado.fecha);' +
                '          if (!isNaN(fecha.getTime())) {' +
                '            fechaInput.value = fecha.toISOString().split("T")[0];' +
                '          }' +
                '        }' +
                '        if (codigoInput) codigoInput.value = (resultado.codigo || resultado.articulo || "");' +
                '        if (proveedorInput) proveedorInput.value = resultado.proveedor || "";' +
                '        if (recepcionInput) recepcionInput.value = (resultado.recepcion || resultado.orden || "");' +
                '        if (loteInput) loteInput.value = resultado.lote || "";' +
                '        if (descripcionInput) descripcionInput.value = (resultado.descripcion || resultado.especificacion || resultado.itemNombre || "");' +
                '        if (cantidadRechazadaInput) cantidadRechazadaInput.value = (resultado.cantidadRechazada || resultado.ejecucion || "");' +
                '        modal.show();' +
                '      }' +
                '    } catch (e) {' +
                '      console.error("Error en llenarFormularioDesdeResultado:", e);' +
                '      alert("Error al llenar el formulario: " + e.toString());' +
                '    }' +
                '  }' +
                '  function inicializarCheckboxes(resultados) {' +
                '    try {' +
                '      var checkTodos = document.getElementById("checkTodos");' +
                '      var checksFilas = document.querySelectorAll(".check-fila");' +
                '      if (checkTodos) {' +
                '        checkTodos.onclick = function() {' +
                '          var isChecked = this.checked;' +
                '          checksFilas.forEach(function(check) {' +
                '            check.checked = isChecked;' +
                '          });' +
                '        };' +
                '      }' +
                '      if (checksFilas.length > 0) {' +
                '        checksFilas.forEach(function(check) {' +
                '          check.onclick = function() {' +
                '            if (!this.checked && checkTodos) {' +
                '              checkTodos.checked = false;' +
                '            } else if (checkTodos) {' +
                '              var todosMarcados = true;' +
                '              checksFilas.forEach(function(c) {' +
                '                if (!c.checked) todosMarcados = false;' +
                '              });' +
                '              checkTodos.checked = todosMarcados;' +
                '            }' +
                '          };' +
                '        });' +
                '      }' +
                '      window.resultadosBusqueda = resultados || [];' +
                '    } catch (e) {' +
                '      console.error("Error en inicializarCheckboxes:", e);' +
                '    }' +
                '  }' +
                '  function obtenerFilasSeleccionadas() {' +
                '    try {' +
                '      var checksFilas = document.querySelectorAll(".check-fila:checked");' +
                '      var seleccionados = [];' +
                '      checksFilas.forEach(function(check) {' +
                '        var id = check.getAttribute("data-id");' +
                '        var index = parseInt(check.getAttribute("data-index"));' +
                '        if (id && window.resultadosBusqueda && window.resultadosBusqueda[index]) {' +
                '          seleccionados.push(window.resultadosBusqueda[index]);' +
                '        }' +
                '      });' +
                '      return seleccionados;' +
                '    } catch (e) {' +
                '      console.error("Error en obtenerFilasSeleccionadas:", e);' +
                '      return [];' +
                '    }' +
                '  }' +
                '  btnImprimir.onclick = function() {' +
                '    try {' +
                '      var areaId = selectArea.value;' +
                '      var etiquetaId = selectEtiqueta.value;' +
                '      var areaTexto = selectArea.options[selectArea.selectedIndex] ? selectArea.options[selectArea.selectedIndex].text : "";' +
                '      var etiquetaTexto = selectEtiqueta.options[selectEtiqueta.selectedIndex] ? selectEtiqueta.options[selectEtiqueta.selectedIndex].text : "";' +
                '      console.log("Botón Imprimir clickeado - Area:", areaId, "Etiqueta:", etiquetaId, "EtiquetaTexto:", etiquetaTexto);' +
                '      if (areaId && etiquetaId) {' +
                '        var esAprobacionRechazo = etiquetaTexto === "Etiqueta de Aprobación" || etiquetaTexto === "Etiqueta de Rechazo";' +
                '        if (esAprobacionRechazo) {' +
                '          var filasSeleccionadas = obtenerFilasSeleccionadas();' +
                '          if (!filasSeleccionadas || filasSeleccionadas.length === 0) {' +
                '            Swal.fire({' +
                '              icon: "warning",' +
                '              title: "Selección requerida",' +
                '              text: "Para realizar la impresión debe seleccionar al menos una fila.",' +
                '              confirmButtonText: "Aceptar"' +
                '            });' +
                '            return;' +
                '          }' +
                '          ' +
                '          var hoySel = new Date();' +
                '          var fechaStrSel = hoySel.getFullYear() + "-" + String(hoySel.getMonth() + 1).padStart(2, "0") + "-" + String(hoySel.getDate()).padStart(2, "0");' +
                '          var fechaObjSel = new Date(fechaStrSel + "T00:00:00");' +
                '          var fechaSel = fechaObjSel.toLocaleDateString("es-MX");' +
                '          filasSeleccionadas.forEach(function(resultado) {' +
                '            var datos = {};' +
                '            if (etiquetaTexto === "Etiqueta de Aprobación") {' +
                '              datos = {' +
                '                fecha: fechaSel || "",' +
                '                codigo: resultado.articulo || "",' +
                '                cantidad: resultado.cantidad || "",' +
                '                lote: resultado.lote || "",' +
                '                retenciones: "",' +
                '                responsable: ""' +
                '              };' +
                '            } else if (etiquetaTexto === "Etiqueta de Rechazo") {' +
                '              datos = {' +
                '                folio: resultado.orden || "",' +
                '                fecha: fechaSel || "",' +
                '                codigo: resultado.articulo || "",' +
                '                proveedor: resultado.proveedor || "",' +
                '                recepcion: resultado.ejecucion || "",' +
                '                lote: resultado.lote || "",' +
                '                descripcion: resultado.especificacion || "",' +
                '                cantidadRechazada: resultado.cantidad || "",' +
                '                comentarios: ""' +
                '              };' +
                '            }' +
                '            if (datos) {' +
                '              console.log("Generando etiqueta con datos desde tabla:", datos, "Área:", areaTexto, "Etiqueta:", etiquetaTexto);' +
                '              var formSel = document.createElement("form");' +
                '              formSel.method = "POST";' +
                '              formSel.action = suiteletUrl;' +
                '              formSel.target = "_blank";' +
                '              var actionInputSel = document.createElement("input");' +
                '              actionInputSel.type = "hidden";' +
                '              actionInputSel.name = "action";' +
                '              actionInputSel.value = "generarEtiqueta";' +
                '              formSel.appendChild(actionInputSel);' +
                '              var datosInputSel = document.createElement("input");' +
                '              datosInputSel.type = "hidden";' +
                '              datosInputSel.name = "datos";' +
                '              datosInputSel.value = JSON.stringify(datos);' +
                '              formSel.appendChild(datosInputSel);' +
                '              var areaInputSel = document.createElement("input");' +
                '              areaInputSel.type = "hidden";' +
                '              areaInputSel.name = "areaNombre";' +
                '              areaInputSel.value = areaTexto;' +
                '              formSel.appendChild(areaInputSel);' +
                '              var etiquetaInputSel = document.createElement("input");' +
                '              etiquetaInputSel.type = "hidden";' +
                '              etiquetaInputSel.name = "etiquetaNombre";' +
                '              etiquetaInputSel.value = etiquetaTexto;' +
                '              formSel.appendChild(etiquetaInputSel);' +
                '              document.body.appendChild(formSel);' +
                '              formSel.submit();' +
                '              document.body.removeChild(formSel);' +
                '            }' +
                '          });' +
                '          return;' +
                '        }' +
                '        ' +
                '        var esDistribucionTicket = areaTexto === "Distribución" && (etiquetaTexto === "Ticket caja" || etiquetaTexto === "Ticket parcial");' +
                '        if (esDistribucionTicket) {' +
                '          var filasDist = obtenerFilasSeleccionadas();' +
                '          if (!filasDist || filasDist.length === 0) {' +
                '            Swal.fire({ icon: "warning", title: "Selección requerida", text: "Para realizar la impresión debe seleccionar al menos una fila de la tabla.", confirmButtonText: "Aceptar" });' +
                '            return;' +
                '          }' +
                '          filasDist.forEach(function(resultado) {' +
                '            var datos = {};' +
                '            if (etiquetaTexto === "Ticket caja") {' +
                '              datos = { internalId: resultado.id, pedidoVentas: resultado.folio || "", cliente: resultado.cliente || "", caja: resultado.ubicacion || "" };' +
                '            } else if (etiquetaTexto === "Ticket parcial") {' +
                '              datos = { internalId: resultado.id, pedidoVentas: resultado.folio || "", fecha: resultado.fecha || "", cliente: resultado.cliente || "" };' +
                '            }' +
                '            if (Object.keys(datos).length) {' +
                '              var formDist = document.createElement("form");' +
                '              formDist.method = "POST";' +
                '              formDist.action = suiteletUrl;' +
                '              formDist.target = "_blank";' +
                '              formDist.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="action"; i.value="generarEtiqueta"; return i; })());' +
                '              formDist.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="datos"; i.value=JSON.stringify(datos); return i; })());' +
                '              formDist.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="areaNombre"; i.value=areaTexto; return i; })());' +
                '              formDist.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="etiquetaNombre"; i.value=etiquetaTexto; return i; })());' +
                '              document.body.appendChild(formDist);' +
                '              formDist.submit();' +
                '              document.body.removeChild(formDist);' +
                '            }' +
                '          });' +
                '          return;' +
                '        }' +
                '        ' +
                '        var esRecepcLineasImp = areaTexto === "Recepción Componentes" && (etiquetaTexto === "ZMT_IMPRESION_ETIQUETA_MISCELANEOS" || etiquetaTexto === "Etiqueta de Identificación Materiales");' +
                '        if (esRecepcLineasImp) {' +
                '          var filasMisc = obtenerFilasSeleccionadas();' +
                '          if (!filasMisc || filasMisc.length === 0) {' +
                '            Swal.fire({ icon: "warning", title: "Selección requerida", text: "Seleccione al menos una fila de la tabla de resultados.", confirmButtonText: "Aceptar" });' +
                '            return;' +
                '          }' +
                '          var vistosMisc = {};' +
                '          filasMisc.forEach(function(resultado) {' +
                '            var tidMisc = resultado.interno != null && resultado.interno !== "" ? String(resultado.interno) : "";' +
                '            if (!tidMisc || vistosMisc[tidMisc]) return;' +
                '            vistosMisc[tidMisc] = true;' +
                '            var datosMisc = { internalId: tidMisc, id: tidMisc };' +
                '            var formMisc = document.createElement("form");' +
                '            formMisc.method = "POST";' +
                '            formMisc.action = suiteletUrl;' +
                '            formMisc.target = "_blank";' +
                '            formMisc.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="action"; i.value="generarEtiqueta"; return i; })());' +
                '            formMisc.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="datos"; i.value=JSON.stringify(datosMisc); return i; })());' +
                '            formMisc.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="areaNombre"; i.value=areaTexto; return i; })());' +
                '            formMisc.appendChild((function(){ var i=document.createElement("input"); i.type="hidden"; i.name="etiquetaNombre"; i.value=etiquetaTexto; return i; })());' +
                '            document.body.appendChild(formMisc);' +
                '            formMisc.submit();' +
                '            document.body.removeChild(formMisc);' +
                '          });' +
                '          return;' +
                '        }' +
                '        ' +
                '        var esEtiquetaRechazo = etiquetaTexto === "Etiqueta de Rechazo";' +
                '        var hoy = new Date();' +
                '        var fechaStr = hoy.getFullYear() + "-" + String(hoy.getMonth() + 1).padStart(2, "0") + "-" + String(hoy.getDate()).padStart(2, "0");' +
                '        var fechaObj = new Date(fechaStr + "T00:00:00");' +
                '        var fecha = fechaObj.toLocaleDateString("es-MX");' +
                '        ' +
                '        var datos;' +
                '        if (esEtiquetaRechazo) {' +
                '          datos = {' +
                '            folio: "",' +
                '            fecha: fecha || "",' +
                '            codigo: "",' +
                '            proveedor: "",' +
                '            recepcion: "",' +
                '            lote: "",' +
                '            descripcion: "",' +
                '            cantidadRechazada: "",' +
                '            comentarios: ""' +
                '          };' +
                '        } else {' +
                '          datos = {' +
                '            fecha: fecha || "",' +
                '            codigo: "",' +
                '            cantidad: "",' +
                '            lote: "",' +
                '            retenciones: "",' +
                '            responsable: ""' +
                '          };' +
                '        }' +
                '        ' +
                '        console.log("Generando etiqueta con datos:", datos, "Área:", areaTexto, "Etiqueta:", etiquetaTexto);' +
                '        var form = document.createElement("form");' +
                '        form.method = "POST";' +
                '        form.action = suiteletUrl;' +
                '        form.target = "_blank";' +
                '        ' +
                '        var actionInput = document.createElement("input");' +
                '        actionInput.type = "hidden";' +
                '        actionInput.name = "action";' +
                '        actionInput.value = "generarEtiqueta";' +
                '        form.appendChild(actionInput);' +
                '        ' +
                '        var datosInput = document.createElement("input");' +
                '        datosInput.type = "hidden";' +
                '        datosInput.name = "datos";' +
                '        datosInput.value = JSON.stringify(datos);' +
                '        form.appendChild(datosInput);' +
                '        ' +
                '        var areaInput = document.createElement("input");' +
                '        areaInput.type = "hidden";' +
                '        areaInput.name = "areaNombre";' +
                '        areaInput.value = areaTexto;' +
                '        form.appendChild(areaInput);' +
                '        ' +
                '        var etiquetaInput = document.createElement("input");' +
                '        etiquetaInput.type = "hidden";' +
                '        etiquetaInput.name = "etiquetaNombre";' +
                '        etiquetaInput.value = etiquetaTexto;' +
                '        form.appendChild(etiquetaInput);' +
                '        ' +
                '        document.body.appendChild(form);' +
                '        form.submit();' +
                '        document.body.removeChild(form);' +
                '      } else {' +
                '        alert("Por favor, seleccione un Área y una Etiqueta");' +
                '      }' +
                '    } catch (e) {' +
                '      console.error("Error en btnImprimir.onclick:", e);' +
                '      alert("Error: " + e.toString());' +
                '    }' +
                '  };' +
                '  ' +
                '  var btnLimpiar = document.getElementById("btnLimpiar");' +
                '  if (btnLimpiar) {' +
                '    btnLimpiar.onclick = function() {' +
                '      try {' +
                '        selectArea.value = "";' +
                '        selectEtiqueta.innerHTML = "";' +
                '        var defOpt = document.createElement("option");' +
                '        defOpt.value = "";' +
                '        defOpt.text = "-- Seleccione primero un Área --";' +
                '        selectEtiqueta.appendChild(defOpt);' +
                '        selectEtiqueta.disabled = true;' +
                '        eliminarLabelDescripcion();' +
                '        btnImprimir.disabled = true;' +
                '        btnBuscar.disabled = true;' +
                '        if (containerResultados) containerResultados.innerHTML = "";' +
                '      } catch (e) {' +
                '        console.error("Error al limpiar filtros:", e);' +
                '      }' +
                '    };' +
                '  }' +
                '  ' +
                '  var btnGenerarEtiqueta = document.getElementById("btnGenerarEtiqueta");' +
                '  if (btnGenerarEtiqueta) {' +
                '    btnGenerarEtiqueta.onclick = function() {' +
                '      try {' +
                '        var fechaInput = document.getElementById("inputFecha");' +
                '        var codigoInput = document.getElementById("inputCodigo");' +
                '        var cantidadInput = document.getElementById("inputCantidad");' +
                '        var loteInput = document.getElementById("inputLote");' +
                '        var retencionesInput = document.getElementById("inputRetenciones");' +
                '        var responsableInput = document.getElementById("inputResponsable");' +
                '        ' +
                '        var fecha = fechaInput ? fechaInput.value : "";' +
                '        if (fecha) {' +
                '          var fechaObj = new Date(fecha + "T00:00:00");' +
                '          fecha = fechaObj.toLocaleDateString("es-MX");' +
                '        }' +
                '        ' +
                '        var areaTexto = selectArea.options[selectArea.selectedIndex] ? selectArea.options[selectArea.selectedIndex].text : "";' +
                '        var etiquetaTexto = selectEtiqueta.options[selectEtiqueta.selectedIndex] ? selectEtiqueta.options[selectEtiqueta.selectedIndex].text : "";' +
                '        ' +
                '        var datos = {' +
                '          fecha: fecha || "",' +
                '          codigo: codigoInput ? codigoInput.value : "",' +
                '          cantidad: cantidadInput ? cantidadInput.value : "",' +
                '          lote: loteInput ? loteInput.value : "",' +
                '          retenciones: retencionesInput ? retencionesInput.value : "",' +
                '          responsable: responsableInput ? responsableInput.value : ""' +
                '        };' +
                '        ' +
                '        console.log("Generando etiqueta con datos:", datos, "Área:", areaTexto, "Etiqueta:", etiquetaTexto);' +
                '        var form = document.createElement("form");' +
                '        form.method = "POST";' +
                '        form.action = suiteletUrl;' +
                '        form.target = "_blank";' +
                '        ' +
                '        var actionInput = document.createElement("input");' +
                '        actionInput.type = "hidden";' +
                '        actionInput.name = "action";' +
                '        actionInput.value = "generarEtiqueta";' +
                '        form.appendChild(actionInput);' +
                '        ' +
                '        var datosInput = document.createElement("input");' +
                '        datosInput.type = "hidden";' +
                '        datosInput.name = "datos";' +
                '        datosInput.value = JSON.stringify(datos);' +
                '        form.appendChild(datosInput);' +
                '        ' +
                '        var areaInput = document.createElement("input");' +
                '        areaInput.type = "hidden";' +
                '        areaInput.name = "areaNombre";' +
                '        areaInput.value = areaTexto;' +
                '        form.appendChild(areaInput);' +
                '        ' +
                '        var etiquetaInput = document.createElement("input");' +
                '        etiquetaInput.type = "hidden";' +
                '        etiquetaInput.name = "etiquetaNombre";' +
                '        etiquetaInput.value = etiquetaTexto;' +
                '        form.appendChild(etiquetaInput);' +
                '        ' +
                '        document.body.appendChild(form);' +
                '        form.submit();' +
                '        document.body.removeChild(form);' +
                '        var modalElement = document.getElementById("modalDatosEtiqueta");' +
                '        if (modalElement) {' +
                '          try {' +
                '            var modal = bootstrap.Modal.getInstance(modalElement);' +
                '            if (modal) modal.hide();' +
                '            else {' +
                '              modalElement.style.display = "none";' +
                '              modalElement.classList.remove("show");' +
                '            }' +
                '          } catch (e) {' +
                '            modalElement.style.display = "none";' +
                '            modalElement.classList.remove("show");' +
                '          }' +
                '        }' +
                '      } catch (e) {' +
                '        console.error("Error en btnGenerarEtiqueta.onclick:", e);' +
                '        alert("Error: " + e.toString());' +
                '      }' +
                '    };' +
                '  } else {' +
                '    console.error("Botón btnGenerarEtiqueta no encontrado");' +
                '  }' +
                '  ' +
                '  var btnGenerarEtiquetaRechazo = document.getElementById("btnGenerarEtiquetaRechazo");' +
                '  if (btnGenerarEtiquetaRechazo) {' +
                '    btnGenerarEtiquetaRechazo.onclick = function() {' +
                '      try {' +
                '        var folioInput = document.getElementById("inputFolioRechazo");' +
                '        var fechaInput = document.getElementById("inputFechaRechazo");' +
                '        var codigoInput = document.getElementById("inputCodigoRechazo");' +
                '        var proveedorInput = document.getElementById("inputProveedorRechazo");' +
                '        var recepcionInput = document.getElementById("inputRecepcionRechazo");' +
                '        var loteInput = document.getElementById("inputLoteRechazo");' +
                '        var descripcionInput = document.getElementById("inputDescripcionRechazo");' +
                '        var cantidadRechazadaInput = document.getElementById("inputCantidadRechazada");' +
                '        var comentariosInput = document.getElementById("inputComentariosRechazo");' +
                '        ' +
                '        var fecha = fechaInput ? fechaInput.value : "";' +
                '        if (fecha) {' +
                '          var fechaObj = new Date(fecha + "T00:00:00");' +
                '          fecha = fechaObj.toLocaleDateString("es-MX");' +
                '        }' +
                '        ' +
                '        var areaTexto = selectArea.options[selectArea.selectedIndex] ? selectArea.options[selectArea.selectedIndex].text : "";' +
                '        var etiquetaTexto = selectEtiqueta.options[selectEtiqueta.selectedIndex] ? selectEtiqueta.options[selectEtiqueta.selectedIndex].text : "";' +
                '        ' +
                '        var datos = {' +
                '          folio: folioInput ? folioInput.value : "",' +
                '          fecha: fecha || "",' +
                '          codigo: codigoInput ? codigoInput.value : "",' +
                '          proveedor: proveedorInput ? proveedorInput.value : "",' +
                '          recepcion: recepcionInput ? recepcionInput.value : "",' +
                '          lote: loteInput ? loteInput.value : "",' +
                '          descripcion: descripcionInput ? descripcionInput.value : "",' +
                '          cantidadRechazada: cantidadRechazadaInput ? cantidadRechazadaInput.value : "",' +
                '          comentarios: comentariosInput ? comentariosInput.value : ""' +
                '        };' +
                '        ' +
                '        console.log("Generando etiqueta de rechazo con datos:", datos, "Área:", areaTexto, "Etiqueta:", etiquetaTexto);' +
                '        var form = document.createElement("form");' +
                '        form.method = "POST";' +
                '        form.action = suiteletUrl;' +
                '        form.target = "_blank";' +
                '        ' +
                '        var actionInput = document.createElement("input");' +
                '        actionInput.type = "hidden";' +
                '        actionInput.name = "action";' +
                '        actionInput.value = "generarEtiqueta";' +
                '        form.appendChild(actionInput);' +
                '        ' +
                '        var datosInput = document.createElement("input");' +
                '        datosInput.type = "hidden";' +
                '        datosInput.name = "datos";' +
                '        datosInput.value = JSON.stringify(datos);' +
                '        form.appendChild(datosInput);' +
                '        ' +
                '        var areaInput = document.createElement("input");' +
                '        areaInput.type = "hidden";' +
                '        areaInput.name = "areaNombre";' +
                '        areaInput.value = areaTexto;' +
                '        form.appendChild(areaInput);' +
                '        ' +
                '        var etiquetaInput = document.createElement("input");' +
                '        etiquetaInput.type = "hidden";' +
                '        etiquetaInput.name = "etiquetaNombre";' +
                '        etiquetaInput.value = etiquetaTexto;' +
                '        form.appendChild(etiquetaInput);' +
                '        ' +
                '        document.body.appendChild(form);' +
                '        form.submit();' +
                '        document.body.removeChild(form);' +
                '        var modalElement = document.getElementById("modalDatosEtiquetaRechazo");' +
                '        if (modalElement) {' +
                '          try {' +
                '            var modal = bootstrap.Modal.getInstance(modalElement);' +
                '            if (modal) modal.hide();' +
                '            else {' +
                '              modalElement.style.display = "none";' +
                '              modalElement.classList.remove("show");' +
                '            }' +
                '          } catch (e) {' +
                '            modalElement.style.display = "none";' +
                '            modalElement.classList.remove("show");' +
                '          }' +
                '        }' +
                '      } catch (e) {' +
                '        console.error("Error en btnGenerarEtiquetaRechazo.onclick:", e);' +
                '        alert("Error: " + e.toString());' +
                '      }' +
                '    };' +
                '  } else {' +
                '    console.error("Botón btnGenerarEtiquetaRechazo no encontrado");' +
                '  }' +
                '}' +
                'if (document.readyState === "loading") {' +
                '  document.addEventListener("DOMContentLoaded", function() { setTimeout(initModulo, 100); });' +
                '} else {' +
                '  setTimeout(initModulo, 100);' +
                '}' +
                '</script>';
            
            return html;
        } catch (e) {
            log.error('generarHTMLContenido', 'Error al generar HTML: ' + e.toString());
            return '<div class="alert alert-danger">Error al cargar el módulo. Por favor, contacte al administrador del sistema.</div>';
        }
    }

    /**
     * Función principal que se ejecuta cuando se carga el Suitelet
     */
    function onRequest(context) {
        try {
            var request = context.request;
            var response = context.response;

            if (request.method === 'GET') {
                try {
                    // Crear el formulario de NetSuite
                    var form = serverWidget.createForm({
                        title: ' '
                    });

                    // Agregar campo INLINEHTML con todo el contenido HTML y Bootstrap
                    var htmlField = form.addField({
                        id: 'custpage_html_content',
                        type: serverWidget.FieldType.INLINEHTML,
                        label: 'Contenido'
                    });
                    
                    // Generar el HTML con Bootstrap y toda la lógica
                    var htmlContent = generarHTMLContenido();
                    htmlField.defaultValue = htmlContent;

                    response.writePage(form);
                } catch (e) {
                    log.error('onRequest - GET', 'Error al crear formulario: ' + e.toString());
                    response.write('Error al cargar el formulario. Por favor, contacte al administrador del sistema.');
                }
            } else if (request.method === 'POST') {
                try {
                    var action = request.parameters.action;
                    
                    if (action === 'getEtiquetas') {
                        // Configurar headers para JSON
                        response.setHeader({
                            name: 'Content-Type',
                            value: 'application/json; charset=UTF-8'
                        });
                        
                        var areaId = request.parameters.areaId;
                        var etiquetas = getEtiquetasPorArea(areaId);
                        response.write(JSON.stringify({
                            success: true,
                            etiquetas: etiquetas
                        }));
                    } else if (action === 'getDescripcion') {
                        // Configurar headers para JSON
                        response.setHeader({
                            name: 'Content-Type',
                            value: 'application/json; charset=UTF-8'
                        });
                        
                        var areaId = request.parameters.areaId;
                        var etiquetaTexto = request.parameters.etiquetaTexto;
                        var descripcion = getDescripcionPorAreaYEtiqueta(areaId, etiquetaTexto);
                        
                        response.write(JSON.stringify({
                            success: true,
                            descripcion: descripcion
                        }));
                    } else if (action === 'buscar') {
                        // Configurar headers para JSON
                        response.setHeader({
                            name: 'Content-Type',
                            value: 'application/json; charset=UTF-8'
                        });
                        
                        var areaId = request.parameters.areaId;
                        var etiquetaTexto = request.parameters.etiquetaTexto;
                        var areaTexto = request.parameters.areaTexto || '';
                        
                        if (!areaId || !etiquetaTexto) {
                            response.write(JSON.stringify({
                                success: false,
                                error: 'Faltan parámetros requeridos'
                            }));
                            return;
                        }
                        
                        try {
                            var filtros = {
                                areaId: areaId,
                                etiquetaTexto: etiquetaTexto
                            };
                            var opciones = { maxResults: 1000 };
                            var resultados = [];
                            var tablaHTML = '';
                            
                            var esDistribucionTicket = (areaTexto === 'Distribución') && (etiquetaTexto === 'Ticket caja' || etiquetaTexto === 'Ticket parcial');
                            if (esDistribucionTicket) {
                                resultados = busquedasEtiquetas.buscarOrdenesVentaDistribucion(filtros, opciones);
                                tablaHTML = busquedasEtiquetas.generarTablaResultadosDistribucion(resultados);
                            } else if (etiquetaTexto === 'Etiqueta de Aprobación') {
                                resultados = busquedasEtiquetas.buscarAprobacionRechazo(filtros, opciones);
                                tablaHTML = busquedasEtiquetas.generarTablaResultados(resultados, etiquetaTexto);
                            } else if (etiquetaTexto === 'Etiqueta de Rechazo') {
                                resultados = busquedasEtiquetas.buscarAprobacionRechazo(filtros, opciones);
                                tablaHTML = busquedasEtiquetas.generarTablaResultados(resultados, etiquetaTexto);
                            } else if (areaTexto === 'Recepción Componentes' && etiquetaTexto === 'Etiqueta de Identificación Materiales') {
                                resultados = busquedasEtiquetas.buscarRecepcionesEtiquetaIdentificacionMateriales(opciones);
                                tablaHTML = busquedasEtiquetas.generarTablaResultadosIdentificacionMateriales(resultados);
                            } else if (areaTexto === 'Recepción Componentes' && etiquetaTexto === 'ZMT_IMPRESION_ETIQUETA_MISCELANEOS') {
                                resultados = busquedasEtiquetas.buscarRecepcionesEtiquetaMiscelaneos(opciones);
                                tablaHTML = busquedasEtiquetas.generarTablaResultadosMiscelaneos(resultados);
                            }

                            response.write(JSON.stringify({
                                success: true,
                                resultados: resultados,
                                tablaHTML: tablaHTML,
                                total: resultados.length
                            }));
                        } catch (e) {
                            log.error('onRequest - buscar', 'Error: ' + e.toString());
                            response.write(JSON.stringify({
                                success: false,
                                error: e.toString()
                            }));
                        }
                    } else if (action === 'generarEtiqueta') {
                        try {
                            var datosJson = request.parameters.datos;
                            if (!datosJson) {
                                throw new Error('No se recibieron datos');
                            }
                            var datos = JSON.parse(datosJson);

                            // Obtener área y etiqueta seleccionadas
                            var areaNombre = request.parameters.areaNombre || '';
                            var etiquetaNombre = request.parameters.etiquetaNombre || '';

                            // Para Ticket parcial: nutrir datos.items desde búsqueda de líneas de la OV
                            if (etiquetaNombre === 'Ticket parcial' && (datos.internalId || datos.id)) {
                                var transId = datos.internalId || datos.id;
                                datos.items = busquedasEtiquetas.buscarLineasOrdenVenta(transId);
                            }

                            // Misceláneos e Identificación Materiales: líneas por recepción (SuiteQL)
                            if (etiquetaNombre === 'ZMT_IMPRESION_ETIQUETA_MISCELANEOS' || etiquetaNombre === 'Etiqueta de Identificación Materiales') {
                                if (!datos.lineas || !datos.lineas.length) {
                                    var receiptIdLineas = datos.internalId || datos.id;
                                    if (!receiptIdLineas) {
                                        throw new Error('Falta el identificador interno de la recepción.');
                                    }
                                    datos.lineas = busquedasEtiquetas.buscarLineasRecepcionMiscelaneos(receiptIdLineas);
                                    if (!datos.lineas || !datos.lineas.length) {
                                        throw new Error('No hay líneas de ítem para imprimir en esta recepción.');
                                    }
                                }
                            }

                            // Generar HTML usando la función correspondiente según área y etiqueta
                            var htmlEtiqueta = generarEtiquetaHTML(datos, areaNombre, etiquetaNombre);
                            
                            var renderer = render.create();
                            renderer.templateContent = htmlEtiqueta;

                            // Generar nombre de archivo basado en la etiqueta
                            var nombreArchivo = 'Etiqueta_' + (etiquetaNombre || 'Aprobacion') + '.pdf';
                            nombreArchivo = nombreArchivo.replace(/[^a-zA-Z0-9_.-]/g, '_'); // Limpiar caracteres especiales
                            
                            var pdfFile = renderer.renderAsPdf();
                            pdfFile.name = nombreArchivo;
                            response.writeFile({
                                file: pdfFile,
                                isInline: true
                            });                            
                        } catch (e) {
                            log.error('onRequest - generarEtiqueta', 'Error: ' + e.toString());
                            // En caso de error, devolver JSON con el error
                            response.setHeader({
                                name: 'Content-Type',
                                value: 'application/json; charset=UTF-8'
                            });
                            response.write(JSON.stringify({
                                success: false,
                                error: e.toString()
                            }));
                        }
                    } else {
                        // Configurar headers para JSON
                        response.setHeader({
                            name: 'Content-Type',
                            value: 'application/json; charset=UTF-8'
                        });
                        
                        response.write(JSON.stringify({
                            success: false,
                            error: 'Acción no válida'
                        }));
                    }
                } catch (e) {
                    log.error('onRequest - POST', 'Error al procesar POST: ' + e.toString());
                    response.write(JSON.stringify({
                        success: false,
                        error: e.toString()
                    }));
                }
            } else {
                log.error('onRequest', 'Método HTTP no soportado: ' + request.method);
                response.write('Método no soportado');
            }
        } catch (e) {
            log.error('onRequest', 'Error general en onRequest: ' + e.toString());
            if (context && context.response) {
                context.response.write('<html><body><h1>Error crítico</h1><p>Por favor, contacte al administrador.</p></body></html>');
            }
        }
    }

    function xmlEscape(str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
    }

    function loadTemplate(fileId) {
        var f = file.load({ id: fileId });
        return f.getContents();
    }
      
    // Reemplaza {{KEY}} en el HTML
    function applyTemplate(html, data) {
    return html.replace(/\{\{(\w+)\}\}/g, function (_, key) {
        return (data[key] !== undefined && data[key] !== null) ? String(data[key]) : '';
    });
    }

    return {
        onRequest: onRequest
    };
});
