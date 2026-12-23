INSERT INTO products VALUES ('A', 'Товар А'), ('B', 'Товар Б');
INSERT INTO listings (product, market, external_id) VALUES
  ('A', 'Ozon', 'OZ-101'), ('A', 'WB', 'WB-301'),
  ('B', 'Ozon', 'OZ-102'), ('B', 'WB', 'WB-302');

-- Цены и суммы расходов в копейках, расходы на всю строку продажи.
INSERT INTO receipts (date, product, qty, price) VALUES
  ('2026-12-01', 'A', 1, 80000),
  ('2026-12-03', 'A', 3, 100000),
  ('2026-12-04', 'B', 5, 60000);
INSERT INTO sales (date, listing, qty, price) VALUES
  ('2026-12-05', 1, 2, 150000),
  ('2026-12-06', 2, 1, 150000),
  ('2026-12-07', 3, 2, 120000);
INSERT INTO expenses VALUES
  (1, 'commission', 30000), (1, 'logistics', 10000), (1, 'ads', 15000),
  (2, 'commission', 15000), (2, 'logistics', 5000),  (2, 'ads', 10000),
  (3, 'commission', 24000), (3, 'logistics', 12000), (3, 'ads', 8000);
