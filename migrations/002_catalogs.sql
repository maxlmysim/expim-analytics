-- Переход с первого демо на справочники. Существующие операции сохраняются.
ALTER TABLE listings DROP CONSTRAINT listings_market_check,
    ADD CONSTRAINT listings_market_fkey FOREIGN KEY (market) REFERENCES markets(id);
ALTER TABLE expenses DROP CONSTRAINT expenses_kind_check,
    ADD CONSTRAINT expenses_kind_fkey FOREIGN KEY (kind) REFERENCES expense_types(id);
