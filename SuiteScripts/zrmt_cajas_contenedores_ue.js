/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope Public
 */
define(['N/search', 'N/record'], (search, record) => {
  // Sublista y campos en IF
  const SUBLIST_ITEM = 'item';
  const FLD_ITEM = 'item';
  const FLD_QTY = 'quantity';
  const FLD_COL_ETIQUETAS = 'custcol_empet_etiquetas';
  const FLD_COL_CAJAS = 'custcol_empet_cajas';

  // Custom record y campos
  const CR_EMPAQUE = 'customrecord_empaque_etiquetas';
  const FLD_CR_CLIENTE = 'custrecord_empet_cliente';
  const FLD_CR_ARTICULO = 'custrecord_empet_articulo';
  const FLD_CR_PIEZAS = 'custrecord_empet_prepack';
  const FLD_CR_NUM_ETIQUETAS = 'custrecord_empet_num_etiquetas';
  const FLD_CR_NUM_CAJAS = 'custrecord_empet_num_cajas';

  /**
   * Devuelve { [itemId]: { piezas, numEtiquetas, numCajas } }
   */
  function loadEmpaqueConfigs(clienteId, itemIds) {
    if (!clienteId || !itemIds || itemIds.length === 0) return {};

    const configByItem = {};
    const srch = search.create({
      type: CR_EMPAQUE,
      filters: [
        [FLD_CR_CLIENTE, 'anyof', clienteId],
        'AND',
        [FLD_CR_ARTICULO, 'anyof', itemIds]
      ],
      columns: [
        FLD_CR_ARTICULO,
        FLD_CR_PIEZAS,
        FLD_CR_NUM_ETIQUETAS,
        FLD_CR_NUM_CAJAS
      ]
    });

    srch.run().each(r => {
      const itemId = String(r.getValue({ name: FLD_CR_ARTICULO }));
      const piezas = parseFloat(r.getValue({ name: FLD_CR_PIEZAS })) || 0;
      const numEtiquetas = parseFloat(r.getValue({ name: FLD_CR_NUM_ETIQUETAS })) || 0;
      const numCajas = parseFloat(r.getValue({ name: FLD_CR_NUM_CAJAS })) || 0;
      if (itemId) configByItem[itemId] = { piezas, numEtiquetas, numCajas };
      return true;
    });

    return configByItem;
  }

  function beforeSubmit(context) {
    try {
      const isRelevant =
          context.type === context.UserEventType.CREATE ||
          context.type === context.UserEventType.EDIT ||
          context.type === context.UserEventType.XEDIT ||
          context.type === context.UserEventType.COPY;
      if (!isRelevant) return;

      const rec = context.newRecord; // NO dinámico
      if (rec.type !== record.Type.ITEM_FULFILLMENT) return;

      const clienteId = rec.getValue({ fieldId: 'entity' });
      if (!clienteId) {
        log.debug('Empaque etiquetas', 'IF sin cliente; omitiendo cálculo.');
        return;
      }

      const lineCount = rec.getLineCount({ sublistId: SUBLIST_ITEM });
      if (!lineCount) return;

      // 1) Recolectar items únicos en la IF
      const itemSet = new Set();
      for (let i = 0; i < lineCount; i++) {
        const itemId = rec.getSublistValue({
          sublistId: SUBLIST_ITEM,
          fieldId: FLD_ITEM,
          line: i
        });
        if (itemId) itemSet.add(String(itemId));
      }
      const itemIds = Array.from(itemSet);
      if (itemIds.length === 0) return;

      // 2) Cargar configuraciones de empaque por item
      const configByItem = loadEmpaqueConfigs(clienteId, itemIds);

      // 3) Aplicar a cada línea (redondeo hacia arriba)
      for (let i = 0; i < lineCount; i++) {
        const itemId = String(
            rec.getSublistValue({
              sublistId: SUBLIST_ITEM,
              fieldId: FLD_ITEM,
              line: i
            }) || ''
        );
        const qty = parseFloat(
            rec.getSublistValue({
              sublistId: SUBLIST_ITEM,
              fieldId: FLD_QTY,
              line: i
            })
        ) || 0;

        const cfg = configByItem[itemId];
        if (!cfg) continue;

        const { piezas, numEtiquetas, numCajas } = cfg;
        if (!piezas || piezas <= 0) continue; // evitar /0 o datos inválidos

        const factor = qty / piezas;
        const etiquetas = Math.ceil(factor * (numEtiquetas || 0));
        const cajas = Math.ceil(factor * (numCajas || 0));

        rec.setSublistValue({
          sublistId: SUBLIST_ITEM,
          fieldId: FLD_COL_ETIQUETAS,
          line: i,
          value: etiquetas
        });
        rec.setSublistValue({
          sublistId: SUBLIST_ITEM,
          fieldId: FLD_COL_CAJAS,
          line: i,
          value: cajas
        });
      }
    } catch (e) {
      log.error('Empaque etiquetas - beforeSubmit', e);
    }
  }

  return { beforeSubmit };
});
