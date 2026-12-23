-- Начало периода намеренно не участвует в расчёте остатка.
WITH used AS (
    SELECT a.batch, SUM(a.qty) AS qty
    FROM allocations a JOIN sales s ON s.id = a.sale
    WHERE s.date <= $1
    GROUP BY a.batch
)
SELECT r.id, r.date, r.product, r.price, r.qty AS received,
       r.qty - COALESCE(u.qty, 0) AS qty
FROM receipts r LEFT JOIN used u ON u.batch = r.id
WHERE r.date <= $1 AND r.qty <> COALESCE(u.qty, 0)
ORDER BY r.date, r.id;
