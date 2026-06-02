SELECT 
    BUILTIN.DF(c.category) AS categoria,
    e.itemid AS codigo,
    e.displayname AS descripcion,

    -- ADMIN
    SUM(
        CASE 
            WHEN c.custentitysubcatego_zermat_alta_cliente_ = 3
            THEN ABS(
                CASE 
                    WHEN NVL(d.rate, 0) > 0 
                    THEN d.rate * d.quantity
                    WHEN NVL(d.netamount, 0) != 0
                    THEN d.netamount * d.quantity
                    ELSE 0
                END
            ) / NVL(a.exchangerate, 1)
            ELSE 0
        END
    ) AS Importe_AI_CDZ_Admin,

    SUM(
        CASE 
            WHEN c.custentitysubcatego_zermat_alta_cliente_ = 3
            THEN 1
            ELSE 0
        END
    ) AS Cantidad_CDZ_Admin,

    -- NO ADMIN
    SUM(
        CASE 
            WHEN c.custentitysubcatego_zermat_alta_cliente_ NOT IN (3, 8, 10, 11)
                 OR c.custentitysubcatego_zermat_alta_cliente_ IS NULL
            THEN ABS(
                CASE 
                    WHEN NVL(d.rate, 0) > 0 
                    THEN d.rate * d.quantity
                    WHEN NVL(d.netamount, 0) != 0
                    THEN d.netamount * d.quantity
                    ELSE 0
                END
            ) / NVL(a.exchangerate, 1)
            ELSE 0
        END
    ) AS Importe_AI_CDZ_NOAdmin,

    SUM(
        CASE 
            WHEN c.custentitysubcatego_zermat_alta_cliente_ NOT IN (3, 8, 10, 11)
                 OR c.custentitysubcatego_zermat_alta_cliente_ IS NULL
            THEN 1
            ELSE 0
        END
    ) AS Cantidad_CDZ_NOAdmin,

    -- INTERNACIONAL
    SUM(
        CASE 
            WHEN c.custentitysubcatego_zermat_alta_cliente_ IN (8, 10, 11)
            THEN ABS(
                CASE 
                    WHEN NVL(d.rate, 0) > 0 
                    THEN d.rate * d.quantity
                    WHEN NVL(d.netamount, 0) != 0
                    THEN d.netamount * d.quantity
                    ELSE 0
                END
            ) / NVL(a.exchangerate, 1)
            ELSE 0
        END
    ) AS Importe_AI_CDZ_INTERNACIONAL,

    SUM(
        CASE 
            WHEN c.custentitysubcatego_zermat_alta_cliente_ IN (8, 10, 11)
            THEN 1
            ELSE 0
        END
    ) AS Cantidad_CDZ_INTERNACIONAL,

    BUILTIN.DF(f.custbodycustomlist_zrmt_tipo_de_orden) AS Tipo,
    b.country AS Pais,
    b.state AS Estado,
    TO_CHAR(a.trandate, 'DD-MON-YYYY') AS Fecha,
    f.tranid AS Pedido,
    a.tranid AS Factura,
    c.entityid || ' ' || c.companyname AS Cliente

FROM transaction a
INNER JOIN TransactionShippingAddress b 
    ON b.NKey = a.ShippingAddress
LEFT JOIN customer c 
    ON a.entity = c.id
LEFT JOIN TransactionLine d 
    ON a.id = d.transaction
LEFT JOIN transaction f 
    ON d.createdfrom = f.id
LEFT JOIN item e 
    ON d.item = e.id

WHERE a.recordtype = 'invoice'
  AND d.taxline = 'F'
  AND d.iscogs = 'F'
  AND d.linesequencenumber > 0
  AND a.trandate >= TO_DATE('01/01/2026', 'MM/DD/YYYY')
  AND (NVL(d.rate, 0) > 0 OR NVL(d.netamount, 0) > 0)

GROUP BY
    BUILTIN.DF(c.category),
    e.itemid,
    e.displayname,
    BUILTIN.DF(f.custbodycustomlist_zrmt_tipo_de_orden),
    b.country,
    b.state,
    a.trandate,
    f.tranid,
    a.tranid,
    c.entityid,
    c.companyname

ORDER BY
    categoria,
    codigo,
    Fecha,
    Factura