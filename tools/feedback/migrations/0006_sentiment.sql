-- Ánimo del jugador en cada feedback: positive | mixed | negative | neutral (NULL = la IA todavía no lo leyó).
ALTER TABLE items ADD COLUMN sentiment TEXT;
-- Para que el relleno encuentre los pendientes sin recorrer la tabla entera cada 5 minutos.
CREATE INDEX IF NOT EXISTS idx_items_sentiment ON items(sentiment, created_at);
