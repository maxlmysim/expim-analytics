-- Одна строка на продажу за период включительно. До соединения сворачиваем
-- обе связи 1:N независимо, иначе расходы повторятся для каждой партии.
WITH selected AS (
    SELECT s.id, s.date, l.product, l.market, s.qty, s.price, s.qty::bigint * s.price AS revenue
    FROM sales s JOIN listings l ON l.id = s.listing
    WHERE s.date BETWEEN $1 AND $2
), fifo AS (
    SELECT a.sale, SUM(a.qty::bigint * r.price)::bigint AS cost,
           SUM(a.qty) = MAX(s.qty) AND bool_and(r.product=s.product AND r.date<=s.date) AS valid,
           json_agg(json_build_object(
               'batch', r.id, 'date', r.date, 'price', r.price, 'qty', a.qty
           ) ORDER BY r.date, r.id) AS allocations
    FROM selected s JOIN allocations a ON a.sale = s.id
    JOIN receipts r ON r.id = a.batch
    GROUP BY a.sale
), fees AS (
    SELECT e.sale, SUM(e.amount) AS total, jsonb_object_agg(e.kind, e.amount) AS amounts
    FROM selected s JOIN expenses e ON e.sale = s.id
    GROUP BY e.sale
)
SELECT s.*, f.cost, f.allocations, f.valid, COALESCE(e.total, 0) AS expenses,
       COALESCE(e.amounts, '{}'::jsonb) AS fees, s.revenue - f.cost - COALESCE(e.total, 0) AS profit
FROM selected s LEFT JOIN fifo f ON f.sale = s.id LEFT JOIN fees e ON e.sale = s.id
ORDER BY s.date, s.id;
