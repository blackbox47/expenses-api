-- Adds per-cycle start dates (salary arrived early/late). Production runs with synchronize off, so apply once:
--   mysql -u <user> -p expenses < scripts/migrations/2026-12-21-cycle-overrides.sql
-- or inside the Docker MySQL container (run from expenses-api/):
--   docker compose exec -T mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < scripts/migrations/2026-12-21-cycle-overrides.sql

CREATE TABLE IF NOT EXISTS cycle_overrides (
  cycleKey VARCHAR(10) NOT NULL,
  startDate VARCHAR(10) NOT NULL,
  updatedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (cycleKey)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
