/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/ui/serverWidget', 'N/runtime', 'N/search', 'N/encode', 'N/query', 'N/log'], (ui, runtime, search, encode, query, log) => {

  const TITLE = 'ZMT Ventas Cliente Artículo';

  function onRequest(context) {
    try {
      const req = context.request;
      const res = context.response;

      // Endpoint AJAX (misma URL) -> JSON
      const action = (req.parameters.action || '').toLowerCase();
      if (action === 'search') {
        const filters = extractFilters(req.parameters);
        const data = runSearch(filters); 
        res.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
        res.write(JSON.stringify({ ok: true, rows: data }));
        return;
      }

      // Catálogos para dropdowns (PAIS, SUBCATEGORIA CLIENTE, FAMILIA DESCUENTO)
      if (action === 'getcatalogs') {
        var catalogs = loadCatalogs();
        res.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
        res.write(JSON.stringify({ ok: true, catalogs: catalogs }));
        return;
      }

      // Export Excel (HTML con formato para Excel)
      if (action === 'export') {
        const filters = extractFilters(req.parameters);
        const data = runSearch(filters) || [];

        // Definición de columnas en el orden de la tabla
        const cols = [
          { key: 'fecha_factura',       header: 'FECHA FACTURA',        fmt: 'date'     },
          { key: 'nac_int',             header: 'NAC / INT',            fmt: 'text'     },
          { key: 'pais',                header: 'PAIS',                 fmt: 'text'     },
          { key: 'num_cliente',         header: 'NUM CLIENTE',          fmt: 'text'     },
          { key: 'nombre_cliente',      header: 'NOMBRE CLIENTE',       fmt: 'text'     },
          { key: 'etiqueta_cliente',    header: 'ETIQUETA CLIENTE',     fmt: 'text'     },
          { key: 'categoria',           header: 'CATEGORIA',            fmt: 'text'     },
          { key: 'subcategoria_cliente',header: 'SUBCATEGORIA CLIENTE', fmt: 'text'     },
          { key: 'codigo',              header: 'CODIGO',               fmt: 'text'     },
          { key: 'descripcion',         header: 'DESCRIPCION',          fmt: 'text'     },
          { key: 'familia',             header: 'FAM',                  fmt: 'text'     },
          { key: 'cantidad',            header: 'CANTIDAD',             fmt: 'number'   },
          { key: 'precio_a_i',          header: 'PRECIO A.I',           fmt: 'currency' },
          { key: 'precio_i_i',          header: 'PRECIO I.I',           fmt: 'currency' },
          { key: 'moneda',              header: 'MONEDA',               fmt: 'text'     },
          { key: 'importe_mxn_a_i',     header: 'IMPORTE MXN A.I',      fmt: 'currency' },
          { key: 'importe_mxn_i_i',     header: 'IMPORTE MX I.I',       fmt: 'currency' },
          { key: 'factura',             header: 'FACTURA',              fmt: 'text'     },
          { key: 'pedido',              header: 'PEDIDO',               fmt: 'text'     },
          { key: 'tipo_pedido',         header: 'TIPO PEDIDO',          fmt: 'text'     },
          { key: 'referencia_pedido',   header: 'REFERENCIA PEDIDO',    fmt: 'text'     },
          { key: 'descuento',           header: 'DESCUENTO',            fmt: 'number'   },
          { key: 'precio_catalogo',     header: 'PRECIO_CATALOGO',      fmt: 'number'   },
          { key: 'tendencia',           header: 'TENDENCIA',            fmt: 'text'     },
          { key: 'codigo_comercial',    header: 'CODIGO_COMERCIAL',     fmt: 'text'     },
          { key: 'codigo_paquete',      header: 'CODIGO_PAQUETE',       fmt: 'text'     },
          { key: 'marca',               header: 'MARCA',                fmt: 'text'     },
          { key: 'submarca',            header: 'SUBMARCA',             fmt: 'text'     },
          { key: 'tipo_producto',       header: 'TIPO PRODUCTO',        fmt: 'text'     },
          { key: 'segmento_de_uso',     header: 'SEGMENTO DE USO',      fmt: 'text'     },
          { key: 'tecnica',             header: 'TECNICA',              fmt: 'text'     },
          { key: 'genero',              header: 'GENERO',               fmt: 'text'     },
          { key: 'contenido',           header: 'CONTENIDO',            fmt: 'text'     },
          { key: 'campana',             header: 'CAMPAÑA',              fmt: 'text'     },
          { key: 'periodo',             header: 'PERIODO',              fmt: 'text'     },
          { key: 'gerente_ventas',      header: 'GERENTE VENTAS',       fmt: 'text'     },
          { key: 'cuenta_padre',        header: 'CUENTA PADRE',         fmt: 'text'     },
          { key: 'consignacion',        header: 'CONSIGNACIÓN',         fmt: 'text'     },
          { key: 'porcentaje_comision', header: 'PORCENTAJE COMISION',  fmt: 'number'   },
          { key: 'sistema_comercial',   header: 'SISTEMA COMERCIAL',    fmt: 'text'     },
          { key: 'porcentaje_regalias', header: '%REGALIAS',            fmt: 'number'   },
          { key: 'referencias_licencias', header: 'REFERENCIA LICENCIAS', fmt: 'text'   }
        ];

        function fmtNumber(v) {
          var n = Number(v);
          if (!isFinite(n)) return '';
          return n.toString();
        }

        function fmtDate(v) {
          if (!v) return '';
          try {
            var d = (v instanceof Date) ? v : new Date(v);
            if (!isFinite(d.getTime())) return String(v);
            var dd = ('0' + d.getDate()).slice(2-2+1); // small trick but easier: use standard
          } catch (e) {
            return String(v);
          }
          // mejor devolver yyyy-mm-dd para que Excel lo detecte
          var yyyy = d.getFullYear();
          var mm = ('0' + (d.getMonth() + 1)).slice(-2);
          var dd2 = ('0' + d.getDate()).slice(-2);
          return yyyy + '-' + mm + '-' + dd2;
        }

        function buildCellStyle(fmt) {
          if (fmt === 'number')   return 'mso-number-format:"#,##0.00";';
          if (fmt === 'currency') return 'mso-number-format:"$#,##0.00";';
          if (fmt === 'date')     return 'mso-number-format:"dd/mm/yyyy";';
          return '';
        }

        let html = '<html><head><meta charset="utf-8"></head><body>';
        html += '<table border="1" cellspacing="0" cellpadding="2"><thead><tr>';
        cols.forEach(c => {
          html += '<th style="background:#c0392b;color:#ffffff;font-weight:bold;white-space:nowrap;text-align:center;">'
               + escapeHtml(c.header)
               + '</th>';
        });
        html += '</tr></thead><tbody>';

        (data || []).forEach(row => {
          html += '<tr>';
          cols.forEach(c => {
            var raw = row[c.key];
            var val = '';
            if (c.fmt === 'number' || c.fmt === 'currency') {
              val = fmtNumber(raw);
            } else if (c.fmt === 'date') {
              val = fmtDate(raw);
            } else {
              val = (raw == null ? '' : String(raw));
            }
            var style = buildCellStyle(c.fmt);
            html += '<td style="mso-number-format:\\\"General\\\";' + style + '">'
                 + escapeHtml(val)
                 + '</td>';
          });
          html += '</tr>';
        });

        html += '</tbody></table></body></html>';

        res.setHeader({ name: 'Content-Type', value: 'application/vnd.ms-excel; charset=utf-8' });
        res.setHeader({ name: 'Content-Disposition', value: 'attachment; filename=\"ZMT_Ventas_Cliente_Articulo.xls\"' });
        res.write('\uFEFF' + html);
        return;
      }

      // UI normal
      const form = ui.createForm({ title: TITLE });

      // Un SOLO control HTML con TODO: filtros, botones, tabla
      const htmlFld = form.addField({
        id: 'custpage_html',
        type: ui.FieldType.INLINEHTML,
        label: 'HTML'
      });

      const suiteletUrl = req.url;
      htmlFld.defaultValue = buildHtml({ suiteletUrl });

      res.writePage(form);

    } catch (e) {
      const errMsg = (e && e.message) ? e.message : String(e);
      const action = (context.request.parameters.action || '').toLowerCase();
      if (action === 'search' || action === 'export') {
        context.response.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
        context.response.write(JSON.stringify({ ok: false, message: errMsg }));
      } else {
        context.response.write('Error: ' + escapeHtml(errMsg));
      }
    }
  }

  /** =========================
   *  UI (HTML Bootstrap + Swal + DataTables)
   *  ========================= */
  function buildHtml({ suiteletUrl }) {

    const BOOTSTRAP_CSS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css';
    const BOOTSTRAP_JS  = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js';
    const JQUERY        = 'https://code.jquery.com/jquery-3.7.1.min.js';
    const SWEETALERT2   = 'https://cdn.jsdelivr.net/npm/sweetalert2@11';
    const DT_CSS        = 'https://cdn.datatables.net/2.0.8/css/dataTables.bootstrap5.min.css';
    const DT_JS         = 'https://cdn.datatables.net/2.0.8/js/dataTables.min.js';
    const DT_BS_JS      = 'https://cdn.datatables.net/2.0.8/js/dataTables.bootstrap5.min.js';

    const filterDefs = [
      { type:'section', label:'GENERAL' },
      { id:'fecha_factura_desde', label:'Fecha Factura (desde)', type:'date' },
      { id:'fecha_factura_hasta', label:'Fecha Factura (hasta)', type:'date' },
      { id:'nac_int', label:'Nacional / Internacional', type:'select', options:['', 'Nacional', 'Internacional'] },
      { id:'categoria_cliente', label:'Categoría Cliente', type:'catalog', catalogKey:'categoria_cliente' },
      { id:'subcategoria_cliente', label:'Subcategoría Cliente', type:'catalog', catalogKey:'subcategoria_cliente' },
      { id:'pais', label:'País', type:'catalog', catalogKey:'pais' },
      { id:'moneda', label:'Moneda', type:'catalog', catalogKey:'moneda' },

      { type:'section', label:'TRANSACCION' },
      { id:'factura', label:'Factura', type:'text' },
      { id:'pedido', label:'Pedido', type:'text' },
      { id:'tipo_pedido', label:'Tipo Pedido', type:'catalog', catalogKey:'tipo_pedido' },
      { id:'num_cliente', label:'Numero Cliente', type:'text' },
      { id:'nombre_cliente', label:'Nombre Cliente', type:'text' },
      { id:'gerente_ventas', label:'Gerente de Ventas', type:'catalog', catalogKey:'gerente_ventas' },
      { id:'consignacion', label:'Consignación', type:'select', options:['', 'Si', 'No'] },
      { id:'sistema_comercial', label:'Sistema Comercial', type:'text' },
      { id:'etiqueta_cliente', label:'Etiqueta Cliente', type:'text' },

      { type:'section', label:'ITEM' },
      { id:'codigo', label:'Código', type:'text' },
      { id:'familia_descuento', label:'Familia Descuento', type:'catalog', catalogKey:'familia_descuento' },
      { id:'codigo_comercial', label:'Código Comercial', type:'text' },
      { id:'codigo_paquete', label:'Código de Paquete', type:'text' },

      { type:'section', label:'CATEGORIA VENTAS' },
      { id:'categoria', label:'Categoría', type:'catalog', catalogKey:'categoria' },
      { id:'marca', label:'Marca', type:'catalog', catalogKey:'marca' },
      { id:'submarca', label:'SubMarca', type:'catalog', catalogKey:'submarca' },
      { id:'tipo_producto', label:'Tipo Producto', type:'catalog', catalogKey:'tipo_producto' },
      { id:'segmento_de_uso', label:'Segmento Uso', type:'catalog', catalogKey:'segmento_de_uso' },
      { id:'genero', label:'Genero', type:'catalog', catalogKey:'genero' },
      { id:'contenido', label:'Contenido', type:'text' },

      { type:'section', label:'CATEGORIA CAMPAÑA' },
      { id:'campana', label:'Campaña (año)', type:'catalog', catalogKey:'campana' },
      { id:'periodo', label:'Periodo (Mes)', type:'catalog', catalogKey:'periodo' }
    ];

    var catalogs = {
      pais: [],
      categoria_cliente: [],
      subcategoria_cliente: [],
      familia_descuento: [],
      moneda: [],
      categoria: [],
      marca: [],
      submarca: [],
      tipo_producto: [],
      segmento_de_uso: [],
      genero: [],
      campana: [],
      periodo: [],
      gerente_ventas: []
    };
    try {
      catalogs = loadCatalogs();
    } catch (e) {
      log.error('Reporte B1 - buildHtml loadCatalogs', (e && e.message) ? e.message : String(e));
    }

    function toSectionId(label) {
      return String(label || 'SECCION')
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    }

    function groupFilterDefs(defs) {
      var groups = [];
      var current = null;
      (defs || []).forEach(function(def) {
        if (def && def.type === 'section') {
          current = { label: def.label || 'SECCIÓN', items: [] };
          groups.push(current);
          return;
        }
        if (!current) {
          current = { label: 'FILTROS', items: [] };
          groups.push(current);
        }
        current.items.push(def);
      });
      return groups;
    }

    function renderFilterGroup(group, index) {
      var secId = 'zmt_sec_' + toSectionId(group.label) + '_' + String(index || 0);
      var collapseId = secId + '_collapse';
      var headingId = secId + '_heading';
      var expanded = (index === 0); // primera sección abierta por defecto
      var btnClass = expanded ? '' : ' collapsed';
      var showClass = expanded ? ' show' : '';
      var ariaExp = expanded ? 'true' : 'false';

      var inner = (group.items || []).map(function(def) {
        return renderFilter(def, catalogs);
      }).join('\n');

      return `
        <div class="accordion-item zmt-acc-item">
          <h2 class="accordion-header" id="${escapeHtml(headingId)}">
            <button class="accordion-button zmt-acc-btn${btnClass}" type="button"
                    data-bs-toggle="collapse" data-bs-target="#${escapeHtml(collapseId)}"
                    aria-expanded="${ariaExp}" aria-controls="${escapeHtml(collapseId)}">
              ${escapeHtml(group.label)}
            </button>
          </h2>
          <div id="${escapeHtml(collapseId)}" class="accordion-collapse collapse${showClass}"
               aria-labelledby="${escapeHtml(headingId)}">
            <div class="accordion-body pt-3">
              <div class="row g-3">
                ${inner}
              </div>
            </div>
          </div>
          <hr class="zmt-section-hr m-0">
        </div>
      `;
    }

    var filterGroups = groupFilterDefs(filterDefs);
    const filtersHtml = `
      <div class="accordion zmt-acc" id="zmtFiltersAcc">
        ${filterGroups.map(renderFilterGroup).join('\n')}
      </div>
    `;

    const columns = [
      'FECHA FACTURA','NAC / INT','PAIS','NUM CLIENTE','NOMBRE CLIENTE','ETIQUETA CLIENTE','CATEGORIA','SUBCATEGORIA CLIENTE',
      'CODIGO','DESCRIPCION','FAM','CANTIDAD','PRECIO A.I','PRECIO I.I','MONEDA',
      'IMPORTE MXN A.I','IMPORTE MX I.I','FACTURA','PEDIDO','TIPO PEDIDO','REFERENCIA PEDIDO',
      'DESCUENTO','PRECIO_CATALOGO','TENDENCIA','CODIGO_COMERCIAL','CODIGO_PAQUETE',
      'MARCA','SUBMARCA','TIPO PRODUCTO','SEGMENTO DE USO','TECNICA','GENERO','CONTENIDO','CAMPAÑA','PERIODO',
      'GERENTE VENTAS','CUENTA PADRE','CONSIGNACIÓN','PORCENTAJE COMISION','SISTEMA COMERCIAL',
      '%REGALIAS','REFERENCIA LICENCIAS'
    ];

    const ths = columns.map(c => `<th class="text-nowrap">${escapeHtml(c)}</th>`).join('');

    return `
<link rel="stylesheet" href="${BOOTSTRAP_CSS}">
<link rel="stylesheet" href="${DT_CSS}">

<style>
  /* ====== Base ====== */
  body, .uir-page-title-firstline, .uir-page-title, .uir-inline-tag {
    font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif !important;
  }

  .zmt-wrap {
    padding: 16px;
    max-width: 1100px;
    margin: 0 auto;
    overflow-x: hidden;
  }

  /* ====== Hero / Cards (claro y nítido) ====== */
  .zmt-hero{
    border-radius:18px !important;
    padding:16px 18px !important;
    border: 1px solid rgba(0,0,0,.08) !important;
  }
  .zmt-hero .h4 { color:#0f172a !important; font-weight:800 !important; }
  .text-muted-zmt { color: rgba(15,23,42,.75) !important; }

  .zmt-card{
    background:#ffffff !important;
    border:1px solid rgba(0,0,0,.10) !important;
    border-radius:18px !important;
    box-shadow: 0 10px 25px rgba(0,0,0,.06) !important;
  }
  .zmt-card .card-header{
    background:#f8fafc !important;
    border-bottom:1px solid rgba(0,0,0,.08) !important;
    border-top-left-radius:18px !important;
    border-top-right-radius:18px !important;
  }
  .zmt-card .card-header .h6{ color:#0f172a !important; font-weight:800 !important; }

  /* ====== Labels / Inputs (que no se vean tenues) ====== */
  label{
    color:#0f172a !important;
    font-weight:700 !important;
    font-size:.86rem !important;
  }
  .form-control, .form-select{
    background:#ffffff !important;
    border:1px solid rgba(15,23,42,.20) !important;
    color:#0f172a !important;
    border-radius:12px !important;
    box-shadow: none !important;
  }
  .form-control::placeholder{ color: rgba(15,23,42,.45) !important; }
  .form-control:focus, .form-select:focus{
    border-color:#60a5fa !important;
    box-shadow: 0 0 0 .20rem rgba(96,165,250,.25) !important;
  }

  /* ====== Botones (más presentes) ====== */
  .btn-zmt{ border-radius:12px !important; font-weight:700 !important; }
  .btn-primary{ background:#2563eb !important; border-color:#2563eb !important; }
  .btn-success{ background:#16a34a !important; border-color:#16a34a !important; }
  .btn-outline-light{
    color:#0f172a !important;
    border-color: rgba(15,23,42,.20) !important;
    background:#ffffff !important;
  }
  .btn-zmt{
    font-size: 0.85rem;
    padding: 4px 10px;
  }

  /* ====== Secciones de filtros (acordeón) ====== */
  .zmt-acc .accordion-item{
    border: 0 !important;
    background: transparent !important;
  }
  .zmt-acc-btn{
    font-weight: 800 !important;
    color: #0f172a !important;
    background: #fff5f5 !important; /* rojo muy claro */
    border: 1px solid rgba(192,57,43,.18) !important;
    border-radius: 14px !important;
    box-shadow: none !important;
  }
  .zmt-acc-btn:not(.collapsed){
    background: #ffecec !important;
  }
  .zmt-acc .accordion-body{
    background: #ffffff !important;
    border-left: 1px solid rgba(192,57,43,.12) !important;
    border-right: 1px solid rgba(192,57,43,.12) !important;
    border-bottom: 1px solid rgba(192,57,43,.12) !important;
    border-radius: 0 0 14px 14px !important;
  }
  .zmt-section-hr{
    border: 0 !important;
    border-top: 2px solid rgba(168, 47, 33, 0.35) !important; /* línea rojo claro */
    border-radius: 2px;
    margin-top: 2px !important;
    margin-bottom: 2px !important;
  }

  /* ====== Tabla / DataTables ====== */
  #tblResults{
    border:1px solid rgba(0,0,0,.10) !important;
    border-radius:14px !important;
    overflow:hidden !important;
  }

  /* Header rojo + letras blancas */
  #tblResults thead th,
  table.dataTable thead th,
  table.dataTable thead td{
    background:#c0392b !important;
    color:#ffffff !important;
    font-weight:800 !important;
    border-bottom: none !important;
    white-space: nowrap !important;
  }

  /* Filas */
  #tblResults tbody td{ color:#0f172a !important; }
  #tblResults.table-hover tbody tr:hover{
    background: rgba(96,165,250,.10) !important;
  }

  /* DataTables search/paginación */
  .dt-container, .dataTables_wrapper{ color:#0f172a !important; }
  .dt-search input, .dataTables_filter input{
    border-radius:12px !important;
    border:1px solid rgba(15,23,42,.20) !important;
    padding:.35rem .6rem !important;
  }

    /* ====== Layout: que la tabla NO empuje el ancho de la página ====== */
  .zmt-wrap{
    max-width: 100% !important;
    overflow-x: hidden !important; /* evita que el contenedor “crezca” por la tabla */
  }

  /* contenedor exclusivo para scroll horizontal de resultados */
  .zmt-table-scroll{
    width: 100% !important; 
    max-width: min(90vw, 90vw);
    margin: 0 auto;
    overflow-x: auto;
    overflow-y: hidden;
    border-radius: 14px;
  }

  /* Barra horizontal superior sincronizada con la tabla */
  .zmt-top-scroll{
    width: 100%;
    max-width: min(90vw, 90vw);
    margin: 0 auto 8px auto;
    overflow-x: auto;
    overflow-y: hidden;
    height: 16px;
    border-radius: 10px;
    background: rgba(15,23,42,.06);
    display: block;
  }
  .zmt-top-scroll-inner{
    height: 1px; /* solo para generar ancho desplazable */
  }

  /* DataTables cuando usa scrollX */
  .dataTables_scroll{
    width: 100% !important;
  }
  .dataTables_scrollHeadInner,
  .dataTables_scrollBody{
    width: 100% !important;
  }

  /* Dale cuerpo al header desde el inicio (aunque no haya filas) */
  #tblResults thead th,
  table.dataTable thead th,
  .dataTables_scrollHead thead th{
    padding: .65rem .75rem !important;
    vertical-align: middle !important;
  }

  /* Evita que DataTables/Bootstrap intenten “romper” el layout */
#tblResults{
  width: 100% !important;
  min-width: 100% !important;
}

/* Evita que el texto rompa columnas (para que el scroll sea horizontal) */
#tblResults th,
#tblResults td{
  white-space: nowrap !important;
}

 /* Paginación más limpia */
  .dt-paging .pagination{
    gap: 6px !important;
  }
  .dt-paging .page-link{
    min-width: 30px;
    padding: 3px 9px !important;
    font-size: 12px !important;
    line-height: 1.25 !important;
    border-radius: 4px !important;
    border: 1px solid rgba(15,23,42,.18) !important;
  }

  /* eliminar scrolls duplicados de datatables */
.dataTables_scroll{
  overflow: visible !important;
}

.dataTables_scrollBody{
  overflow-x: scroll !important; /* mantener barra inferior visible */
  overflow-y: hidden !important;
  scrollbar-gutter: stable both-edges;
}

.dataTables_scrollHead{
  overflow: hidden !important;
}

.dataTables_scrollHeadInner table,
.dataTables_scrollBody table{
  min-width: max-content !important; /* evita compactar columnas y habilita scroll real */
}

.dataTables_scrollFoot{
  display:none !important;
}

/* Quita bullets y resetea ul/li */
.zmt-wrap .dt-paging ul,
.zmt-wrap .dt-paging ol,
.zmt-wrap .dt-paging li{
  list-style: none !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* Fuerza la paginación en fila (NetSuite a veces la vuelve columna) */
.zmt-wrap .dt-paging .pagination{
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 6px !important;
  padding-left: 0 !important;
  margin: .5rem 0 0 0 !important;
}

/* Fuerza items inline y sin estilos raros */
.zmt-wrap .dt-paging .page-item{
  display: inline-flex !important;
}

/* Botones más bonitos (sin afectar el resto) */
.zmt-wrap .dt-paging .page-link{
  min-width: 30px;
  padding: 3px 9px !important;
  font-size: 12px !important;
  line-height: 1.25 !important;
  border-radius: 4px !important;
  border: 1px solid rgba(15,23,42,.18) !important;
}

/* Evita que el contenedor “salte” o se haga enorme */
.zmt-wrap .dt-paging{
  display: flex !important;
  justify-content: flex-end !important;
}

/* ===== Fix paginación DataTables (bullets + columna) ===== */
.zmt-wrap .dt-paging nav,
.zmt-wrap .dataTables_paginate nav{
  display: flex !important;
  justify-content: flex-end !important; /* a la derecha */
}

.zmt-wrap .dt-paging ul.pagination,
.zmt-wrap .dataTables_paginate ul.pagination{
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 6px !important;

  list-style: none !important;
  padding-left: 0 !important;
  margin: .5rem 0 0 0 !important;
}

.zmt-wrap .dt-paging ul.pagination > li,
.zmt-wrap .dataTables_paginate ul.pagination > li{
  list-style: none !important;
  display: inline-flex !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* por si NetSuite mete bullets por ::marker */
.zmt-wrap .dt-paging li::marker,
.zmt-wrap .dataTables_paginate li::marker{
  content: "" !important;
}

/*
 * Mismo fix aplicado al wrapper de DataTables (por si el DOM queda fuera de .zmt-wrap
 * o el iframe de Suitelet altera el árbol).
 */
#tblResults_wrapper .dt-paging ul,
#tblResults_wrapper .dt-paging ol,
#tblResults_wrapper .dt-paging li{
  list-style: none !important;
  margin: 0 !important;
  padding: 0 !important;
}
#tblResults_wrapper .dt-paging .pagination,
#tblResults_wrapper .dt-paging ul.pagination{
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 6px !important;
  padding-left: 0 !important;
  margin: .5rem 0 0 0 !important;
}
#tblResults_wrapper .dt-paging .page-item,
#tblResults_wrapper .dt-paging ul.pagination > li{
  display: inline-flex !important;
  list-style: none !important;
  margin: 0 !important;
  padding: 0 !important;
}
#tblResults_wrapper .dt-paging nav{
  display: flex !important;
  justify-content: flex-end !important;
}
#tblResults_wrapper .dt-paging{
  display: flex !important;
  justify-content: flex-end !important;
}
#tblResults_wrapper .dt-paging li::marker{
  content: "" !important;
}

</style>

<div class="zmt-wrap">
  <div class="zmt-hero mb-3 d-flex align-items-center justify-content-end gap-2 flex-wrap">

    <button type="button" id="btnSearch" class="btn btn-primary btn-sm btn-zmt">
      🔎 Buscar
    </button>

    <button type="button" id="btnClear" class="btn btn-outline-light btn-sm btn-zmt">
      🧼 Limpiar
    </button>

    <button type="button" id="btnExport" class="btn btn-success btn-sm btn-zmt">
       📊 Exportar Excel
    </button>

  </div>

  <div class="card zmt-card mb-3" >
    <div class="card-header d-flex align-items-center justify-content-between">
      <div class="h6 mb-0 text-white">Filtros</div>
      <button class="btn btn-sm btn-outline-light btn-zmt" type="button"
              data-bs-toggle="collapse" data-bs-target="#filtersCollapse" aria-expanded="true">
        Mostrar / Ocultar
      </button>
    </div>

    <div id="filtersCollapse" class="collapse show">
      <div class="card-body">
        <div class="row g-3">
          ${filtersHtml}
        </div>

        <div class="mt-3 d-flex gap-2 flex-wrap">
          <button type="button" id="btnSearch2" class="btn btn-primary btn-zmt">Buscar</button>
          <button type="button" id="btnClear2" class="btn btn-outline-light btn-zmt">Limpiar</button>
        </div>
      </div>
    </div>
  </div>

  <div class="card zmt-card" >
    <div class="card-header">
      <div class="h6 mb-0 text-white">Resultados</div>
    </div>
    <div class="card-body">

      <div class="zmt-table-scroll" >
        
        <table id="tblResults" class="table table-hover table-sm align-middle w-100">
          <thead><tr>${ths}</tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </div>
  </div>
</div>


<script src="${JQUERY}"></script>
<script src="${BOOTSTRAP_JS}"></script>
<script src="${SWEETALERT2}"></script>
<script src="${DT_JS}"></script>
<script src="${DT_BS_JS}"></script>
<script src="https://cdn.jsdelivr.net/npm/exceljs/dist/exceljs.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/file-saver@2.0.5/dist/FileSaver.min.js"></script>

<script>
  const SUITELET_URL = "https://11081497-sb1.app.netsuite.com/app/site/hosting/scriptlet.nl?script=3424&deploy=1";

  const COLS = ${JSON.stringify(columns)};

  let dt;
  let syncingTopScroll = false;
  let syncingBottomScroll = false;

  function setupTopHorizontalScroll() {
    var topScroll = document.getElementById('zmtTopScroll');
    var topInner = document.getElementById('zmtTopScrollInner');
    var wrapper = document.getElementById('tblResults_wrapper');
    if (!topScroll || !topInner || !wrapper) return;

    var bodyScroll = wrapper.querySelector('.dataTables_scrollBody');
    if (!bodyScroll) return;

    var tableInBody = bodyScroll.querySelector('table');
    var headInner = wrapper.querySelector('.dataTables_scrollHeadInner');
    var contentWidth = Math.max(
      bodyScroll.scrollWidth || 0,
      (tableInBody && tableInBody.scrollWidth) || 0,
      (headInner && headInner.scrollWidth) || 0
    );
    var visibleWidth = bodyScroll.clientWidth || 0;
    topInner.style.width = Math.max(contentWidth, visibleWidth + 1) + 'px';
    topScroll.style.display = 'block';

    if (!topScroll._zmtBound) {
      topScroll.addEventListener('scroll', function() {
        if (syncingBottomScroll) return;
        syncingTopScroll = true;
        bodyScroll.scrollLeft = topScroll.scrollLeft;
        syncingTopScroll = false;
      });
      topScroll._zmtBound = '1';
    }

    if (!bodyScroll._zmtBound) {
      bodyScroll.addEventListener('scroll', function() {
        if (syncingTopScroll) return;
        syncingBottomScroll = true;
        topScroll.scrollLeft = bodyScroll.scrollLeft;
        syncingBottomScroll = false;
      });
      bodyScroll._zmtBound = '1';
    }

    topScroll.scrollLeft = bodyScroll.scrollLeft;
  }

  function formatCurrency(val) {
    var n = parseFloat(val);
    if (isNaN(n)) return '';
    return '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatNumber2(val) {
    var n = parseFloat(val);
    if (isNaN(n)) return '';
    return n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function escapeHtmlClient(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
  }

  function getFilters() {
    const data = {};
    document.querySelectorAll('[data-zmt-filter="1"]').forEach(el => {
      data[el.id] = (el.value || '').trim();
    });
    return data;
  }

  function clearFilters() {
    document.querySelectorAll('[data-zmt-filter="1"]').forEach(el => el.value = '');
  }

  function mapRowToTable(row) {
    return [
      row.fecha_factura || '',
      row.nac_int || '',
      row.pais || '',
      row.num_cliente || '',
      row.nombre_cliente || '',
      row.etiqueta_cliente || '',
      row.categoria || '',
      row.subcategoria_cliente || '',
      row.codigo || '',
      row.descripcion || '',
      row.familia || '',
      row.cantidad != null ? row.cantidad : '',
      row.precio_a_i != null ? row.precio_a_i : '',
      row.precio_i_i != null ? row.precio_i_i : '',
      row.moneda || '',
      row.importe_mxn_a_i != null ? row.importe_mxn_a_i : '',
      row.importe_mxn_i_i != null ? row.importe_mxn_i_i : '',
      row.factura || '',
      row.pedido || '',
      row.tipo_pedido || '',
      row.referencia_pedido || '',
      row.descuento || '',
      row.precio_catalogo != null ? row.precio_catalogo : '',
      row.tendencia || '',
      row.codigo_comercial || '',
      row.codigo_paquete || '',
      row.marca || '',
      row.submarca || '',
      row.tipo_producto || '',
      row.segmento_de_uso || '',
      row.tecnica || '',
      row.genero || '',
      row.contenido || '',
      row.campana || '',
      row.periodo || '',
      row.gerente_ventas || '',
      row.cuenta_padre || '',
      row.consignacion || '',
      row.porcentaje_comision != null ? row.porcentaje_comision : '',
      row.sistema_comercial || '',
      row.porcentaje_regalias != null ? row.porcentaje_regalias : '',
      row.referencias_licencias || ''
    ];
  }

  function initDataTable() {
    if (dt) return;

    dt = new DataTable('#tblResults', {
      responsive: false,          
      scrollX: true,              
      autoWidth: false,

      pageLength: 5000,
      lengthMenu: [1000, 2000, 5000],

      order: [],

      language: {
        processing:     "Procesando...",
        search:         "Buscar:",
        lengthMenu:     "Mostrar _MENU_ registros",
        info:           "Mostrando _START_ a _END_ de _TOTAL_ registros",
        infoEmpty:      "Mostrando 0 a 0 de 0 registros",
        infoFiltered:   "(filtrado de _MAX_ registros totales)",
        loadingRecords: "Cargando...",
        zeroRecords:    "No se encontraron resultados",
        emptyTable:     "No hay datos para mostrar",
        paginate: {
          first:    "Primero",
          previous: "Anterior",
          next:     "Siguiente",
          last:     "Último"
        },
        aria: {
          sortAscending:  ": activar para ordenar ascendente",
          sortDescending: ": activar para ordenar descendente"
        }
      },

      columnDefs: [
        // CANTIDAD (11): numérico con 2 decimales, sin símbolo
        { targets: [11], render: function(data, type) {
          if (type === 'display') return formatNumber2(data);
          if (type === 'sort' || type === 'filter') return parseFloat(data) || 0;
          return data;
        }},
        // Columnas moneda: PRECIO A.I (12), PRECIO I.I (13),
        // IMPORTE MXN A.I (15), IMPORTE MX I.I (16)
        { targets: [12, 13, 15, 16], render: function(data, type) {
          if (type === 'display') return formatCurrency(data);
          if (type === 'sort' || type === 'filter') return parseFloat(data) || 0;
          return data;
        }}
      ]
    });
    if (typeof dt.on === 'function') {
      dt.on('draw', function() {
        setupTopHorizontalScroll();
      });
    }
    window.addEventListener('resize', setupTopHorizontalScroll);
    setTimeout(setupTopHorizontalScroll, 0);
    setTimeout(setupTopHorizontalScroll, 200);
    var tbl = document.getElementById('tblResults');
    if (tbl) tbl._dtApi = dt;
  }

  async function doSearch() {
    const filters = getFilters();

    const loading = Swal.fire({
      title: 'Cargando información, por favor espere...',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });

    try {
      const body = new URLSearchParams({ action: 'search', ...filters });
      const resp = await fetch(SUITELET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        cache: 'no-store'
      });
      const contentType = (resp.headers.get('Content-Type') || '').toLowerCase();
      if (contentType.indexOf('application/json') === -1) {
        const text = await resp.text();
        Swal.close();
        var preview = text.length > 350 ? text.substring(0, 350) + '...' : text;
        Swal.fire({
          icon: 'error',
          title: 'Error de respuesta',
          html: 'El servidor no devolvió JSON. Suele ser sesión expirada o que el parámetro action no llegó.<br><br><small>Inicio de la respuesta:</small><br><pre style="text-align:left;font-size:11px;max-height:180px;overflow:auto;">' + escapeHtmlClient(preview) + '</pre>'
        });
        return;
      }
      const json = await resp.json();

      if (!json || !json.ok) {
        throw new Error((json && json.message) ? json.message : 'Respuesta inválida.');
      }

      const rows = Array.isArray(json.rows) ? json.rows : [];

      initDataTable();
      dt.clear();

      const tableRows = rows.map(mapRowToTable);
      tableRows.forEach(r => dt.row.add(r));
      dt.draw();
      setupTopHorizontalScroll();

      Swal.close();

    } catch (err) {
      Swal.close();
      Swal.fire({ icon: 'error', title: 'Ups', text: (err && err.message) ? err.message : String(err) });
    }
  }

  function fillCatalogSelect(sel, list) {
    if (!sel || sel.tagName !== 'SELECT') return;
    sel.innerHTML = '<option value="">— Selecciona —</option>';
    if (!Array.isArray(list)) list = [];
    list.forEach(function(item) {
      var opt = document.createElement('option');
      opt.value = item.id != null ? String(item.id) : '';
      opt.textContent = item.name != null ? String(item.name) : '';
      sel.appendChild(opt);
    });
  }

  async function loadCatalogs() {
    var catalogIds = ['pais', 'subcategoria_cliente', 'familia_descuento'];
    try {
      var body = new URLSearchParams({ action: 'getcatalogs' });
      var resp = await fetch(SUITELET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        cache: 'no-store'
      });
      var catalogs = { pais: [], subcategoria_cliente: [], familia_descuento: [] };
      if (resp.ok) {
        var ct = (resp.headers.get('Content-Type') || '').toLowerCase();
        if (ct.indexOf('application/json') !== -1) {
          var json = await resp.json();
          if (json && json.ok && json.catalogs) catalogs = json.catalogs;
        }
      }
      catalogIds.forEach(function(id) {
        var sel = document.getElementById(id);
        fillCatalogSelect(sel, catalogs[id]);
      });
    } catch (err) {
      catalogIds.forEach(function(id) {
        var sel = document.getElementById(id);
        if (sel && sel.tagName === 'SELECT' && sel.options.length === 1 && sel.options[0].value === '') {
          sel.options[0].text = '— Error al cargar —';
        }
      });
    }
  }

  function bind() {
    const btnsSearch = ['btnSearch', 'btnSearch2'];
    const btnsClear  = ['btnClear', 'btnClear2'];

    btnsSearch.forEach(id => document.getElementById(id)?.addEventListener('click', doSearch));
    btnsClear.forEach(id => document.getElementById(id)?.addEventListener('click', () => {
      clearFilters();
      try {
        var tbl = document.getElementById('tblResults');
        var api = (tbl && tbl._dtApi) ? tbl._dtApi : dt;
        if (!api && typeof $ !== 'undefined') try { api = $('#tblResults').DataTable(); } catch (q) {}
        if (api) {
          if (typeof api.clear === 'function') api.clear(); else if (typeof api.rows === 'function') api.rows().remove();
          if (typeof api.draw === 'function') api.draw();
        } else if (tbl) {
          var tbody = tbl.querySelector('tbody');
          if (tbody) tbody.innerHTML = '';
        }
      } catch (e) {}
      Swal.fire({ icon: 'info', title: 'Listo', text: 'Filtros  y Resultados restablecidos correctamente.' });
    }));

    const btnExport = document.getElementById('btnExport');
    if (btnExport) {
      btnExport.addEventListener('click', () => {
        exportToExcelClient();
      });
    }
  }

  function onPageReady() {
    initDataTable();
    bind();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onPageReady);
  } else {
    onPageReady();
  }

  async function exportToExcelClient() {
    try {
      initDataTable();
      if (!dt) return;

      const ExcelJS = window.ExcelJS || window.exceljs || window.ExcelJSWorkbook && window.ExcelJSWorkbook.ExcelJS;
      if (!ExcelJS || !ExcelJS.Workbook) {
        Swal.fire({ icon: 'error', title: 'Error', text: 'No se pudo cargar ExcelJS en la página.' });
        return;
      }

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Reporte');

      ws.addRow(COLS);

      const rows = dt.rows({ search: 'applied' }).data().toArray();
      rows.forEach(r => {
        ws.addRow(r);
      });

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(blob, 'ZMT_Ventas_Cliente_Articulo.xlsx');
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Error al exportar', text: (e && e.message) ? e.message : String(e) });
    }
  }

</script>
    `;
  }

  function renderFilter(def, catalogs) {
    const col = 'col-12 col-sm-6 col-lg-4 col-xxl-3';
    if (def.type === 'section') return '';
    if (def.type === 'select') {
      const opts = (def.options || []).map(v => {
        const label = v === '' ? '— Selecciona —' : v;
        return `<option value="${escapeHtml(String(v))}">${escapeHtml(String(label))}</option>`;
      }).join('');
      return `
        <div class="${col}">
          <label for="${escapeHtml(def.id)}" class="form-label">${escapeHtml(def.label)}</label>
          <select id="${escapeHtml(def.id)}" data-zmt-filter="1" class="form-select">
            ${opts}
          </select>
        </div>
      `;
    }
    if (def.type === 'catalog') {
      var list = (catalogs && catalogs[def.catalogKey || def.id]) ? catalogs[def.catalogKey || def.id] : [];
      if (!Array.isArray(list)) list = [];
      var opts = '<option value="">— Selecciona —</option>';
      list.forEach(function(item) {
        var name = (item.name != null && item.name !== '') ? String(item.name) : '';
        var useTextAsValue = (def.id === 'familia_descuento');
        var val = useTextAsValue
          ? name
          : ((item.id != null && item.id !== '') ? String(item.id) : '');
        opts += '<option value="' + escapeHtml(val) + '">' + escapeHtml(name) + '</option>';
      });
      return `
        <div class="${col}">
          <label for="${escapeHtml(def.id)}" class="form-label">${escapeHtml(def.label)}</label>
          <select id="${escapeHtml(def.id)}" data-zmt-filter="1" class="form-select">
            ${opts}
          </select>
        </div>
      `;
    }

    const type = def.type === 'date' ? 'date' : 'text';
    const placeholder = def.type === 'date' ? '' : 'Escribe...';
    return `
      <div class="${col}">
        <label for="${escapeHtml(def.id)}" class="form-label">${escapeHtml(def.label)}</label>
        <input id="${escapeHtml(def.id)}" data-zmt-filter="1" type="${type}" class="form-control" placeholder="${escapeHtml(placeholder)}">
      </div>
    `;
  }

  /**
   * Carga catálogos para dropdowns: PAIS, SUBCATEGORIA CLIENTE, FAMILIA DESCUENTO.
   * nameColIndex/idColIndex = índice de la columna en el SELECT (0-based).
   */
  function loadCatalogs() {
    var out = {
      pais: [],
      categoria_cliente: [],
      subcategoria_cliente: [],
      familia_descuento: [],
      moneda: [],
      tipo_pedido: [],
      categoria: [],
      marca: [],
      submarca: [],
      tipo_producto: [],
      segmento_de_uso: [],
      genero: [],
      campana: [],
      periodo: [],
      gerente_ventas: []
    };
    try {
      var qPais = 'SELECT name, id FROM Country ORDER BY name ASC';
      out.pais = runCatalogQuery(qPais, 0, 1);
    } catch (e) {
      log.error('loadCatalogs pais', (e && e.message) ? e.message : String(e));
    }
    // Categoría Cliente (Customer Category)
    try {
      // Nota: el nombre de tabla puede variar por cuenta/entorno; si falla, solo deja el combo vacío.
      var qCatCli = 'SELECT name, id FROM customercategory ORDER BY name ASC';
      out.categoria_cliente = runCatalogQuery(qCatCli, 0, 1);
    } catch (e) {
      log.error('loadCatalogs categoria_cliente', (e && e.message) ? e.message : String(e));
    }
    try {
      var qSub = 'SELECT id, name FROM customlist1292 ORDER BY name ASC';
      out.subcategoria_cliente = runCatalogQuery(qSub, 1, 0);
    } catch (e) {
      log.error('loadCatalogs subcategoria_cliente', (e && e.message) ? e.message : String(e));
    }
    try {
      var qFam = 'SELECT id, name FROM customlist1825 ORDER BY name ASC';
      out.familia_descuento = runCatalogQuery(qFam, 1, 0);
    } catch (e) {
      log.error('loadCatalogs familia_descuento', (e && e.message) ? e.message : String(e));
    }

    try {
      var qMon = 'SELECT symbol, id FROM currency ORDER BY symbol ASC';
      out.moneda = runCatalogQuery(qMon, 0, 1);
    } catch (e) {
      log.error('loadCatalogs moneda', (e && e.message) ? e.message : String(e));
    }

    try {
      var qTipoPedido = "SELECT id, name FROM customlist_zrmt_tipo_de_orden WHERE isinactive = 'F' ORDER BY name ASC";
      out.tipo_pedido = runCatalogQuery(qTipoPedido, 1, 0);
    } catch (e) {
      log.error('loadCatalogs tipo_pedido', (e && e.message) ? e.message : String(e));
    }

    // Categoria de Ventas
    try {
      var qCat = "SELECT id, name FROM customlist1701 WHERE isinactive = 'F' ORDER BY name ASC";
      out.categoria = runCatalogQuery(qCat, 1, 0);
    } catch (e) {
      log.error('loadCatalogs categoria', (e && e.message) ? e.message : String(e));
    }
    try {
      var qMarca = "SELECT id, name FROM customlist1702 WHERE isinactive = 'F' ORDER BY name ASC";
      out.marca = runCatalogQuery(qMarca, 1, 0);
    } catch (e) {
      log.error('loadCatalogs marca', (e && e.message) ? e.message : String(e));
    }
    try {
      var qSubMarca = 'SELECT name, id FROM customlist1703 ORDER BY name ASC';
      out.submarca = runCatalogQuery(qSubMarca, 0, 1);
    } catch (e) {
      log.error('loadCatalogs submarca', (e && e.message) ? e.message : String(e));
    }
    try {
      var qTipoProd = 'SELECT name, id FROM customlist1704 ORDER BY name ASC';
      out.tipo_producto = runCatalogQuery(qTipoProd, 0, 1);
    } catch (e) {
      log.error('loadCatalogs tipo_producto', (e && e.message) ? e.message : String(e));
    }
    try {
      var qSeg = 'SELECT name, id FROM customlist1820 ORDER BY name ASC';
      out.segmento_de_uso = runCatalogQuery(qSeg, 0, 1);
    } catch (e) {
      log.error('loadCatalogs segmento_de_uso', (e && e.message) ? e.message : String(e));
    }
    try {
      var qGen = 'SELECT name, id FROM customlist1706 ORDER BY name ASC';
      out.genero = runCatalogQuery(qGen, 0, 1);
    } catch (e) {
      log.error('loadCatalogs genero', (e && e.message) ? e.message : String(e));
    }

    // Campaña / Periodo
    try {
      var qCamp = 'SELECT name, id FROM customlist_zi_item_campyearlist ORDER BY name ASC';
      out.campana = runCatalogQuery(qCamp, 0, 1);
    } catch (e) {
      log.error('loadCatalogs campana', (e && e.message) ? e.message : String(e));
    }
    try {
      var qPer = 'SELECT name, id FROM customlist_zi_item_campmeslist ORDER BY name ASC';
      out.periodo = runCatalogQuery(qPer, 0, 1);
    } catch (e) {
      log.error('loadCatalogs periodo', (e && e.message) ? e.message : String(e));
    }

    // Gerente de Ventas
    try {
      var qGer = "SELECT ID, FirstName || ' ' || LastName AS name FROM Employee WHERE IsSalesRep = 'T' AND IsInactive = 'F' ORDER BY name ASC";
      out.gerente_ventas = runCatalogQuery(qGer, 1, 0);
    } catch (e) {
      log.error('loadCatalogs gerente_ventas', (e && e.message) ? e.message : String(e));
    }
    return out;
  }

  /** Ejecuta query SuiteQL y retorna array de { id, name } usando índices de columna. */
  function runCatalogQuery(sql, nameColIndex, idColIndex) {
    var list = [];
    try {
      var paged = query.runSuiteQLPaged({ query: sql, pageSize: 500 });
      var pageRanges = (paged && paged.pageRanges) ? paged.pageRanges : [];
      for (var i = 0; i < pageRanges.length; i++) {
        var pageIndex = (pageRanges[i] && pageRanges[i].index != null) ? pageRanges[i].index : i;
        var page = paged.fetch({ index: pageIndex });
        var pageData = [];
        if (page && page.pagedData && page.pagedData.data && Array.isArray(page.pagedData.data)) {
          pageData = page.pagedData.data;
        } else if (page && page.data) {
          if (Array.isArray(page.data)) {
            pageData = page.data;
          } else if (typeof page.data.forEach === 'function') {
            page.data.forEach(function(r) { pageData.push(r); });
          } else {
            try {
              var it = (typeof page.data.iterator === 'function') ? page.data.iterator() : page.data;
              if (it && typeof it.next === 'function') {
                var n;
                while ((n = it.next()) && !n.done) pageData.push(n.value);
              }
            } catch (iterErr) {
              log.audit('Reporte B1 - runCatalogQuery iterator', (iterErr && iterErr.message) ? iterErr.message : '');
            }
          }
        }

        for (var j = 0; j < pageData.length; j++) {
          var row = pageData[j];
          var nameVal = getCatalogRowValue(row, nameColIndex);
          var idVal = getCatalogRowValue(row, idColIndex);
          list.push({ id: (idVal != null && idVal !== '') ? String(idVal) : '', name: (nameVal != null && nameVal !== '') ? String(nameVal) : '' });
        }
      }
    } catch (e) {
      log.error('Reporte B1 - runCatalogQuery error', (e && e.message) ? e.message : String(e));
    }
    return list;
  }

  function getCatalogRowValue(row, colIndex) {
    if (!row) return '';
    if (row.values != null && Array.isArray(row.values) && colIndex < row.values.length) return row.values[colIndex];
    if (typeof row.getValue === 'function') { try { return row.getValue(colIndex); } catch (e) {} }
    return '';
  }

  /** =========================
   *  Data + utils
   *  ========================= */
  function extractFilters(p) {
    return {
      fecha_factura_desde: p.fecha_factura_desde || '',
      fecha_factura_hasta: p.fecha_factura_hasta || '',
      nac_int: p.nac_int || '',
      pais: p.pais || '',
      categoria_cliente: p.categoria_cliente || '',
      num_cliente: p.num_cliente || '',
      nombre_cliente: p.nombre_cliente || '',
      categoria: p.categoria || '',
      subcategoria_cliente: p.subcategoria_cliente || '',
      codigo: p.codigo || '',
      familia_descuento: p.familia_descuento || '',
      acumula_regalos: p.acumula_regalos || '',
      aplica_comisiones: p.aplica_comisiones || '',
      acumula_clasificacion: p.acumula_clasificacion || '',
      aplica_descuento: p.aplica_descuento || '',
      moneda: p.moneda || '',
      factura: p.factura || '',
      pedido: p.pedido || '',
      tipo_pedido: p.tipo_pedido || '',
      descuento: p.descuento || '',
      codigo_comercial: p.codigo_comercial || '',
      codigo_paquete: p.codigo_paquete || '',
      marca: p.marca || '',
      submarca: p.submarca || '',
      tipo_producto: p.tipo_producto || '',
      segmento_de_uso: p.segmento_de_uso || '',
      genero: p.genero || '',
      contenido: p.contenido || '',
      campana: p.campana || '',
      periodo: p.periodo || '',
      tecnica: p.tecnica || '',
      gerente_ventas: p.gerente_ventas || '',
      cuenta_padre: p.cuenta_padre || '',
      consignacion: p.consignacion || '',
      sistema_comercial: p.sistema_comercial || '',
      etiqueta_cliente: p.etiqueta_cliente || ''
    };
  }

  /**
   * Construye y ejecuta el SuiteQL base del reporte, aplicando solo filtros de fecha factura.
   */
  function runSearch(filters) {
    const baseQuery = [
      "SELECT ",
      "  a.trandate AS fecha_factura,",
      "  CASE WHEN UPPER(BUILTIN.DF(b.country)) IN ('MEXICO','MÉXICO') THEN 'Nacional' ELSE 'Internacional' END AS nac_int,",
      "  BUILTIN.DF(b.country) AS pais,",
      "  c.entityid AS num_cliente,",
      "  c.companyname AS nombre_cliente,",
      "  g.label as etiqueta_cliente,",
      "  BUILTIN.DF(c.category) AS categoria,",
      "  BUILTIN.DF(c.custentitysubcatego_zermat_alta_cliente_) AS subcategoria_cliente,",
      "  e.itemid AS codigo,",
      "  e.displayname AS descripcion,",
      "  d.custcol_zrmt_so_familia_dcto AS familia,",
      "  ABS(d.quantity) AS cantidad,",

      "  ABS((d.netamount / NULLIF(d.quantity, 0))) AS precio_a_i,",
      "  ABS((d.grossamt / NULLIF(d.quantity, 0))) AS precio_i_i,",

      "  BUILTIN.DF(a.currency) AS moneda,",
      
      //"  ABS((d.netamount / NULLIF(d.quantity, 0)) * a.exchangerate) AS importe_mxn_a_i2,",
      //"  ABS((d.grossamt / NULLIF(d.quantity, 0)) * a.exchangerate) AS importe_mxn_i_i2,",

      "  ABS((d.netamount / NULLIF(d.quantity, 0)) * ABS(d.quantity)) AS importe_mxn_a_i,",
      "  ABS((d.grossamt / NULLIF(d.quantity, 0)) * ABS(d.quantity)) AS importe_mxn_i_i,",


      "  a.tranid AS factura,",
      "  BUILTIN.DF(d.createdfrom) AS pedido,",
      "  BUILTIN.DF(f.custbodycustomlist_zrmt_tipo_de_orden) AS tipo_pedido,",
      "  f.custbodyid_pedido_zermat AS referencia_pedido,",
      "  '0.00' AS descuento,",
      "  BUILTIN.DF(d.price) AS precio_catalogo,",
      "  '' AS tendencia,",
      "  ' ' AS codigo_comercial,",
      "  d.custcol_zrmt_so_codpaquete AS codigo_paquete,",
      "  BUILTIN.DF(e.custitem_zi_item_marca) AS marca,",
      "  BUILTIN.DF(e.custitem_zi_item_submarca) AS submarca,",
      "  BUILTIN.DF(e.custitem_zi_item_tipoproducto) AS tipo_producto,",
      "  BUILTIN.DF(e.custitemcustitem_zi_item_seguso) AS segmento_de_uso,",
      "  BUILTIN.DF(d.custcol_zrmt_so_tecnica) AS tecnica,",
      "  BUILTIN.DF(e.custitem_zi_item_genero) AS genero,",
      "  e.custitem_zi_item_contenido as contenido,",
      "  BUILTIN.DF(e.custitem_zi_item_campyear) AS campana,",
      "  BUILTIN.DF(e.custitem_zi_item_campmes) AS periodo,",
      "  BUILTIN.DF(c.salesrep) AS gerente_ventas,",
      "  BUILTIN.DF(c.parent) AS cuenta_padre,",
      "  CASE WHEN c.custentity_es_consignacion = 'T' THEN 'Si' ELSE 'No' END AS consignacion,",
      "  c.custentity_zrmt_cli_comisionporce AS porcentaje_comision,",
      "  a.custbody_zert_sistcomercial as sistema_comercial,",
      "  e.custitemcustitem_zi_item_regalias AS porcentaje_regalias,",
      "  e.custitem_zi_item_reflicencias AS referencias_licencias",
      "FROM transaction a",
      "LEFT JOIN EntityAddress b ON a.shippingaddress = b.nkey",
      "LEFT JOIN transactionShippingAddressbook g ON g.addressbookaddress = b.nkey",
      "LEFT JOIN customer c ON a.entity = c.id",
      "LEFT JOIN TransactionLine d ON a.id = d.transaction",
      "LEFT JOIN transaction f ON d.createdfrom = f.id",
      "LEFT JOIN item e ON d.item = e.id",
      "WHERE a.recordtype IN ('invoice', 'creditmemo')",
      "  AND d.taxline = 'F'",
      "  AND d.iscogs = 'F'",
      "  AND d.linesequencenumber > 0",
      "  AND d.accountinglinetype = 'INCOME'"
    ].join('\n');

    function safeDate(s) {
      if (!s || typeof s !== 'string') return '';
      var t = s.trim();
      return (/^\d{4}-\d{2}-\d{2}$/.test(t)) ? t : '';
    }
    function safeSqlLike(s) {
      if (s == null) return '';
      return String(s).replace(/'/g, "''").replace(/\\/g, '\\\\');
    }
    function safeSqlText(s) {
      if (s == null) return "''";
      return "'" + String(s).replace(/'/g, "''") + "'";
    }
    function normalizeForAccentInsensitiveLike(s) {
      if (s == null) return '';
      return String(s)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w\s]/g, '')
        .trim();
    }
    function safeSqlId(s) {
      if (s == null || s === '') return '0';
      var n = parseInt(s, 10);
      if (!isNaN(n)) return String(n);
      return "'" + String(s).replace(/'/g, "''") + "'";
    }
    var fechaDesde = safeDate(filters.fecha_factura_desde);
    var fechaHasta = safeDate(filters.fecha_factura_hasta);
    var parts = [];
    if (fechaDesde) parts.push("a.trandate >= TO_DATE('" + fechaDesde + "', 'YYYY-MM-DD')");
    if (fechaHasta) parts.push("a.trandate <= TO_DATE('" + fechaHasta + "', 'YYYY-MM-DD')");
    if (filters.nac_int) {
      if (String(filters.nac_int).toLowerCase() === 'nacional') parts.push("UPPER(BUILTIN.DF(b.country)) IN ('MEXICO','MÉXICO')");
      else if (String(filters.nac_int).toLowerCase() === 'internacional') parts.push("(UPPER(BUILTIN.DF(b.country)) NOT IN ('MEXICO','MÉXICO') OR b.country IS NULL)");
    }
    if (filters.pais) parts.push("b.country = " + safeSqlId(filters.pais));
    if (filters.categoria_cliente) parts.push("c.category = " + safeSqlId(filters.categoria_cliente));
    if (filters.num_cliente) parts.push("c.entityid LIKE '%" + safeSqlLike(filters.num_cliente) + "%'");
    if (filters.nombre_cliente) parts.push("c.companyname LIKE '%" + safeSqlLike(filters.nombre_cliente) + "%'");
    if (filters.subcategoria_cliente) parts.push("c.custentitysubcatego_zermat_alta_cliente_ = " + safeSqlId(filters.subcategoria_cliente));
    if (filters.codigo) parts.push("e.itemid LIKE '%" + safeSqlLike(filters.codigo) + "%'");
    if (filters.familia_descuento) parts.push("BUILTIN.DF(d.custcol_zrmt_so_familia_dcto) = " + safeSqlText(filters.familia_descuento));
    if (filters.moneda) parts.push("a.currency = " + safeSqlId(filters.moneda));
    if (filters.factura) parts.push("a.tranid LIKE '%" + safeSqlLike(filters.factura) + "%'");
    if (filters.pedido) parts.push("f.tranid LIKE '%" + safeSqlLike(filters.pedido) + "%'");
    if (filters.tipo_pedido) parts.push("f.custbodycustomlist_zrmt_tipo_de_orden = " + safeSqlId(filters.tipo_pedido));
    if (filters.codigo_comercial) parts.push("d.custcol_zrmt_so_cod_comercial LIKE '%" + safeSqlLike(filters.codigo_comercial) + "%'");
    if (filters.codigo_paquete) parts.push("d.custcol_zrmt_so_codpaquete LIKE '%" + safeSqlLike(filters.codigo_paquete) + "%'");

    // Categoria de Ventas
    if (filters.categoria) parts.push("e.custitem_zi_item_categoria = " + safeSqlId(filters.categoria));
    if (filters.marca) parts.push("e.custitem_zi_item_marca = " + safeSqlId(filters.marca));
    if (filters.submarca) parts.push("e.custitem_zi_item_submarca = " + safeSqlId(filters.submarca));
    if (filters.tipo_producto) parts.push("e.custitem_zi_item_tipoproducto = " + safeSqlId(filters.tipo_producto));
    if (filters.segmento_de_uso) parts.push("e.custitemcustitem_zi_item_seguso = " + safeSqlId(filters.segmento_de_uso));
    if (filters.genero) parts.push("e.custitem_zi_item_genero = " + safeSqlId(filters.genero));
    if (filters.contenido) parts.push("e.custitem_zi_item_contenido LIKE '%" + safeSqlLike(filters.contenido) + "%'");

    // Categoria Campaña PT
    if (filters.campana) parts.push("e.custitem_zi_item_campyear = " + safeSqlId(filters.campana));
    if (filters.periodo) parts.push("e.custitem_zi_item_campmes = " + safeSqlId(filters.periodo));

    // Gerente de Ventas (Sales Rep)
    if (filters.gerente_ventas) parts.push("c.salesrep = " + safeSqlId(filters.gerente_ventas));

    // Consignacion
    if (filters.consignacion) {
      if (String(filters.consignacion).toLowerCase() === 'si') parts.push("c.custentity_es_consignacion = 'T'");
      else if (String(filters.consignacion).toLowerCase() === 'no') parts.push("c.custentity_es_consignacion = 'F'");
    }
    if (filters.sistema_comercial) parts.push("a.custbody_zert_sistcomercial LIKE '%" + safeSqlLike(filters.sistema_comercial) + "%'");
    if (filters.etiqueta_cliente) {
      var etiquetaBusqueda = normalizeForAccentInsensitiveLike(filters.etiqueta_cliente).toUpperCase();
      if (etiquetaBusqueda) {
        parts.push(
          "TRANSLATE(UPPER(NVL(b.addressee, ''))," +
          " 'ÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ'," +
          " 'AAAAAEEEEIIIIOOOOOUUUUNC')" +
          " LIKE '%" + safeSqlLike(etiquetaBusqueda) + "%'"
        );
      }
    }
    var extraWhere = parts.length ? ' AND ' + parts.join(' AND ') : '';
    var fullSql = baseQuery + extraWhere + ' ORDER BY a.id, d.id';
    return runSuiteQLReport(fullSql);
  }

  function runSuiteQLReport(sql) {
    //log.audit('runSuiteQLReport', sql);
    var rows = [];
    try {
      var paged = query.runSuiteQLPaged({ query: sql, pageSize: 1000 });
      var pageRanges = (paged && paged.pageRanges) ? paged.pageRanges : [];
      var pageCount = pageRanges.length;
      for (var i = 0; i < pageCount; i++) {
        var pageIndex = (pageRanges[i] && pageRanges[i].index != null) ? pageRanges[i].index : i;
        var page = paged.fetch({ index: pageIndex });
        var pageData = [];
        if (page && page.pagedData && page.pagedData.data && Array.isArray(page.pagedData.data)) {
          pageData = page.pagedData.data;
        } else if (page && page.data) {
          if (Array.isArray(page.data)) {
            pageData = page.data;
          } else if (typeof page.data.forEach === 'function') {
            page.data.forEach(function(r) { pageData.push(r); });
          } else {
            try {
              var it = (typeof page.data.iterator === 'function') ? page.data.iterator() : page.data;
              if (it && typeof it.next === 'function') {
                var n;
                while ((n = it.next()) && !n.done) pageData.push(n.value);
              }
            } catch (iterErr) {
              log.error('Reporte B1 - iterator skip', (iterErr && iterErr.message) ? iterErr.message : String(iterErr));
            }
          }
        }
        if (i === 0) {
          if (pageData.length > 0 && pageData[0]) {
            var firstRow = pageData[0];
          }
        }
        for (var j = 0; j < pageData.length; j++) {
          rows.push(normalizeSuiteQLRow(pageData[j]));
        }
      }
    } catch (e) {
      log.error('runSuiteQLReport', (e && e.message) ? e.message : String(e));
      throw e;
    }
    return rows;
  }

  var REPORT_COLUMN_IDS = ['fecha_factura','nac_int','pais','num_cliente','nombre_cliente','etiqueta_cliente','categoria','subcategoria_cliente','codigo','descripcion','familia','cantidad','precio_a_i','precio_i_i','moneda','importe_mxn_a_i','importe_mxn_i_i','factura','pedido','tipo_pedido','referencia_pedido','descuento','precio_catalogo','tendencia','codigo_comercial','codigo_paquete','marca','submarca','tipo_producto','segmento_de_uso','tecnica','genero','contenido','campana','periodo','gerente_ventas','cuenta_padre','consignacion','porcentaje_comision','sistema_comercial','porcentaje_regalias','referencias_licencias'];

  function normalizeSuiteQLRow(row) {
    if (!row) return {};
    var out = {};
    for (var k = 0; k < REPORT_COLUMN_IDS.length; k++) {
      var key = REPORT_COLUMN_IDS[k];
      try {
        var v = undefined;
        if (row.values != null && Array.isArray(row.values) && k < row.values.length) {
          v = row.values[k];
        } else if (typeof row.getValue === 'function') {
          try { v = row.getValue({ name: key }); } catch (e1) {}
          if (v === undefined || v === null) try { v = row.getValue(k); } catch (e2) {}
        } else if (row[key] !== undefined) {
          v = row[key];
        }
        out[key] = (v !== undefined && v !== null) ? v : '';
      } catch (err) {
        out[key] = '';
      }
    }
    return out;
  }

  function toCsv(rows) {
    const headers = [
      'fecha_factura','nac_int','pais','num_cliente','nombre_cliente','etiqueta_cliente','categoria','subcategoria_cliente','codigo','descripcion','familia',
      'cantidad','precio_a_i','precio_i_i','moneda','importe_mxn_a_i','importe_mxn_i_i','factura','pedido','tipo_pedido',
      'referencia_pedido','descuento','precio_catalogo','tendencia','codigo_comercial','codigo_paquete','marca',
      'submarca','tipo_producto','segmento_de_uso','tecnica','genero','contenido','campana','periodo','gerente_ventas',
      'cuenta_padre','consignacion','porcentaje_comision','sistema_comercial','porcentaje_regalias','referencias_licencias'
    ];

    const esc = (v) => {
      const s = (v === null || v === undefined) ? '' : String(v);
      if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };

    const lines = [];
    lines.push(headers.join(','));
    (rows || []).forEach(r => {
      lines.push(headers.map(h => esc(r[h])).join(','));
    });
    return lines.join('\n');
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }


  function normalizeHeader(s) {
    return (s || "")
      .toString()
      .trim()
      .toUpperCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ");
  }
  
  function parseNumberLoose(value) {
    if (value == null) return null;
    let s = String(value).trim();
    if (!s) return null;
  
    s = s.replace(/\$/g, "").replace(/\s/g, "");
  
    const hasComma = s.includes(",");
    const hasDot = s.includes(".");
  
    if (hasComma && hasDot) {
      s = s.replace(/,/g, "");
    } else if (hasComma && !hasDot) {
      s = s.replace(",", ".");
    }
  
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  
  function parseDateDMY(value) {
    if (!value) return null;
    const s = String(value).trim();
    if (!s) return null;
  
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) {
      const dd = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      const yyyy = parseInt(m[3], 10);
      const d = new Date(yyyy, mm - 1, dd);
      return isNaN(d.getTime()) ? null : d;
    }
  
    m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if (m) {
      const yyyy = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      const dd = parseInt(m[3], 10);
      const d = new Date(yyyy, mm - 1, dd);
      return isNaN(d.getTime()) ? null : d;
    }
  
    // fallback: Date() nativo
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  
  return { onRequest };
});