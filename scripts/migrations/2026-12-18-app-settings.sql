-- Adds the pay-cycle setting. Production runs with synchronize off, so apply once:
--   mysql -u <user> -p expenses < scripts/migrations/2026-12-18-app-settings.sql
-- or inside the Docker MySQL container (run from expenses-api/):
--   docker compose exec -T mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < scripts/migrations/2026-12-18-app-settings.sql

CREATE TABLE IF NOT EXISTS app_settings (
  id INT NOT NULL,
  cycleStartDay TINYINT UNSIGNED NOT NULL DEFAULT 1,
  updatedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO app_settings (id, cycleStartDay) VALUES (1, 1);
