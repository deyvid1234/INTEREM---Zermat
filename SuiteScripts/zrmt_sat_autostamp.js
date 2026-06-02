/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 * @NModuleScope Public
 */
define(['N/search', 'N/file', 'N/runtime', 'N/https', 'N/url'], function(search, file, runtime, https, url) {

  function startEDocProcess( recordType, recordId, status, sendingMethod ) {
    try {
      let eDocURL, response, campos, newStatus;
      switch ( status ) {
        case '19'://Ready for Certification
          log.audit('Inicia Proceso de Certificación automática', recordId);

          // Se recupera la URL del suitelet de envío de E-Documents
          eDocURL = url.resolveScript({
            scriptId: 'customscript_su_send_e_invoice',
            deploymentId: 'customdeploy_su_send_e_invoice',
            returnExternalUrl: true,
          });
          response = https.post({
            url: eDocURL,
            body: {
              "transType": recordType,
              "transId": recordId,
              "certSendingMethodId": sendingMethod,
              "isAvalara": false
            },
          });
          log.audit('Respuesta de Certificación', response.body);

          campos = search.lookupFields({
            type: recordType,
            id: recordId,
            columns: ['custbody_psg_ei_status','custbody_psg_ei_sending_method']
          });
          newStatus = campos.custbody_psg_ei_status[0]?.value;
          break;

        default:
          log.audit('Inicia Proceso de Generación', recordId);

          // Se recupera la URL del suitelet de generación de E-Documents
          eDocURL = url.resolveScript({
            scriptId: 'customscript_ei_generation_service_su',
            deploymentId: 'customdeploy_ei_generation_service_su',
            returnExternalUrl: true,
          });
          response = https.post({
            url: eDocURL,
            body: {
              "transType": recordType,
              "transId": recordId,
              "certSendingMethodId": true
            },
          });
          let body = JSON.parse( response.body );
          log.audit('Respuesta de Generación', body);
          if( !body || !body.success ) {
            // Si falla la generación, buscar el status actual
            campos = search.lookupFields({
              type: recordType,
              id: recordId,
              columns: ['custbody_psg_ei_status']
            });
            newStatus = campos.custbody_psg_ei_status[0]?.value;
            return newStatus; // Regresar el status actual
          }
          campos = search.lookupFields({
            type: recordType,
            id: recordId,
            columns: ['custbody_psg_ei_status','custbody_psg_ei_sending_method']
          });
          log.audit('Campos después de la generación', campos);

          newStatus = campos.custbody_psg_ei_status[0]?.value;
          // 19 es el estatus Ready for Certification
          if( newStatus != '19' ) {
            return newStatus; // Regresar el status si no está listo para certificar
          }
          let sendMeth = campos['custbody_psg_ei_sending_method'][0]?.value;
          // Llamada recursiva para certificar
          return startEDocProcess( recordType, recordId, newStatus, sendMeth );
      }

      // Regresar el nuevo status al final
      return newStatus;

    } catch (e) {
      log.error({ title: 'startEDocProcess', details: JSON.stringify(e) });
      // En caso de error, intentar obtener el status actual
      try {
        let campos = search.lookupFields({
          type: recordType,
          id: recordId,
          columns: ['custbody_psg_ei_status']
        });
        return campos.custbody_psg_ei_status[0]?.value || 'ERROR';
      } catch (e2) {
        return 'ERROR';
      }
    }
  }

  /**
   * Función getInputData
   * Retorna la búsqueda de facturas de venta
   */
  function getInputData() {
    try {
      log.audit({
        title: 'getInputData',
        details: 'Iniciando búsqueda de facturas de venta'
      });

      // Crear búsqueda de facturas de venta (Invoice)
      var invoiceSearch = search.create({
        type: search.Type.INVOICE,
        filters: [
          ['mainline', 'is', 'T'], 'AND',
          ['custbody_psg_ei_status', 'anyof', 1], 'AND',
          ['custbody_psg_ei_sending_method', 'noneof', '@NONE@']
        ],
        columns: [
          search.createColumn({ name: 'internalid' }),
          search.createColumn({ name: 'tranid' }), // Agregado tranid
          search.createColumn({ name: 'custbody_psg_ei_status' }),
          search.createColumn({ name: 'custbody_psg_ei_sending_method' })
        ]
      });

      return invoiceSearch;

    } catch (e) {
      log.error({
        title: 'Error en getInputData',
        details: e.toString()
      });
    }
  }

  /**
   * Función map
   * Imprime el ID de la factura y envía al reduce
   */
  function map(context) {
    try {
      // Parsear el resultado de la búsqueda
      var searchResult = JSON.parse(context.value);

      // Recuperar correctamente los valores de las columnas
      var invoiceId = searchResult.values.internalid.value;
      var tranId = searchResult.values.tranid; // Número de documento

      // Los campos personalizados vienen en el formato values.nombreCampo
      var status = searchResult.values.custbody_psg_ei_status;
      var sendingMethod = searchResult.values.custbody_psg_ei_sending_method;

      // Extraer el valor del status (puede ser un array con {value, text})
      var statusValue = status && status.length > 0 ? status[0].value : status.value || status;
      var sendingMethodValue = sendingMethod && sendingMethod.length > 0 ? sendingMethod[0].value : sendingMethod.value || sendingMethod;

      // Imprimir el ID de la factura en el log
      log.audit({
        title: 'MAP - Factura encontrada',
        details: 'TranID: ' + tranId +
            ' | Internal ID: ' + invoiceId +
            ' | Status: ' + statusValue +
            ' | Sending Method: ' + sendingMethodValue
      });

      // Llamar a la función de certificación con los valores correctos
      var finalStatus = startEDocProcess('invoice', invoiceId, statusValue, sendingMethodValue);

      log.audit({
        title: 'MAP - Status final después de certificación',
        details: 'TranID: ' + tranId + ' | Status final: ' + finalStatus
      });

      // Enviar al reduce con la llave "1" y un objeto con tranid y status
      context.write({
        key: '1',
        value: JSON.stringify({
          tranId: tranId,
          internalId: invoiceId,
          finalStatus: finalStatus || 'ERROR'
        })
      });

    } catch (e) {
      log.error({
        title: 'Error en map',
        details: 'Context: ' + context.key + ' | Error: ' + e.toString()
      });

      // Enviar al reduce incluso en caso de error
      try {
        var result = JSON.parse(context.value);
        context.write({
          key: '1',
          value: JSON.stringify({
            tranId: result.values.tranid || 'UNKNOWN',
            internalId: result.values.internalid.value || 'UNKNOWN',
            finalStatus: 'ERROR'
          })
        });
      } catch (e2) {
        // Si no se puede recuperar info, enviar algo básico
        context.write({
          key: '1',
          value: JSON.stringify({
            tranId: 'ERROR',
            internalId: 'ERROR',
            finalStatus: 'ERROR'
          })
        });
      }
    }
  }

  /**
   * Función reduce
   * Recibe todos los IDs y genera un archivo CSV
   */
  function reduce(context) {
    try {
      log.audit({
        title: 'REDUCE - Iniciando',
        details: 'Llave: ' + context.key + ' | Cantidad de valores: ' + context.values.length
      });

      // Obtener todos los registros que llegaron
      var allRecords = context.values;

      // Contadores
      var totalCorrect = 0;
      var totalError = 0;

      // Crear el contenido del archivo CSV
      var csvContent = 'Numero Factura,Internal ID,Status Final,Resultado\n';

      // Procesar cada registro
      for (var i = 0; i < allRecords.length; i++) {
        try {
          var record = JSON.parse(allRecords[i]);
          var tranId = record.tranId;
          var internalId = record.internalId;
          var finalStatus = record.finalStatus;

          // Determinar si es correcto o error
          var resultado;
          if (finalStatus === '3') {
            resultado = 'Correcto';
            totalCorrect++;
          } else {
            resultado = 'Error';
            totalError++;
          }

          // Agregar línea al CSV
          csvContent += '"' + tranId + '","' + internalId + '","' + finalStatus + '","' + resultado + '"\n';

        } catch (parseError) {
          log.error({
            title: 'Error parseando registro en reduce',
            details: 'Índice: ' + i + ' | Error: ' + parseError.toString()
          });
          // Agregar línea de error
          csvContent += '"ERROR","ERROR","ERROR","Error"\n';
          totalError++;
        }
      }

      // Crear el archivo CSV en el File Cabinet
      var dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      var fileName = 'invoice_certification_results_' + dateStr + '.csv';

      var fileObj = file.create({
        name: fileName,
        fileType: file.Type.CSV,
        contents: csvContent,
        folder: 5805
      });

      var fileId = fileObj.save();

      log.audit({
        title: 'REDUCE - Archivo CSV creado',
        details: 'File ID: ' + fileId +
            ' | Nombre: ' + fileName +
            ' | Total registros: ' + allRecords.length +
            ' | Correctos: ' + totalCorrect +
            ' | Errores: ' + totalError
      });

      // Escribir el resultado para summarize
      context.write({
        key: 'result',
        value: JSON.stringify({
          fileId: fileId,
          fileName: fileName,
          total: allRecords.length,
          correct: totalCorrect,
          errors: totalError
        })
      });

    } catch (e) {
      log.error({
        title: 'Error en reduce',
        details: 'Llave: ' + context.key + ' | Error: ' + e.toString()
      });
    }
  }

  /**
   * Función summarize
   * Resumen final del proceso
   */
  function summarize(summary) {
    try {
      log.audit({
        title: 'SUMMARIZE - Resumen del proceso',
        details: 'Script completado'
      });

      // Log de estadísticas
      log.audit({
        title: 'Uso de recursos',
        details: 'Uso: ' + summary.usage + ' | Concurrencia: ' + summary.concurrency + ' | Yields: ' + summary.yields
      });

      // Verificar errores en cada etapa
      var mapErrors = 0;
      summary.mapSummary.errors.iterator().each(function(key, error) {
        mapErrors++;
        log.error({
          title: 'Error en MAP',
          details: 'Key: ' + key + ' | Error: ' + error
        });
        return true;
      });

      var reduceErrors = 0;
      summary.reduceSummary.errors.iterator().each(function(key, error) {
        reduceErrors++;
        log.error({
          title: 'Error en REDUCE',
          details: 'Key: ' + key + ' | Error: ' + error
        });
        return true;
      });

      // Obtener la información del archivo creado
      summary.output.iterator().each(function(key, value) {
        try {
          var result = JSON.parse(value);
          log.audit({
            title: 'RESUMEN FINAL',
            details: '====================================\n' +
                'Archivo CSV: ' + result.fileName + '\n' +
                'File ID: ' + result.fileId + '\n' +
                'Total procesados: ' + result.total + '\n' +
                'Certificados correctamente (Status 3): ' + result.correct + '\n' +
                'Con errores: ' + result.errors + '\n' +
                'Errores en MAP: ' + mapErrors + '\n' +
                'Errores en REDUCE: ' + reduceErrors + '\n' +
                '===================================='
          });
        } catch (e) {
          log.audit({
            title: 'Resultado final',
            details: 'Key: ' + key + ' | Value: ' + value
          });
        }
        return true;
      });

    } catch (e) {
      log.error({
        title: 'Error en summarize',
        details: e.toString()
      });
    }
  }

  return {
    getInputData: getInputData,
    map: map,
    reduce: reduce,
    summarize: summarize
  };
});