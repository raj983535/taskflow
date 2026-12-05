# TaskFlow database

PostgreSQL is the agreed relational database direction.

## Planned responsibilities

- Version-controlled schema migrations.
- Safe development/test seed data.
- Relational constraints and indexes justified by actual query patterns.
- Documented local connection, backup, and recovery procedures when relevant.

## Current status

- **PostgreSQL provider (Stage 2):** Neon cloud PostgreSQL (standard PostgreSQL, portable to Docker/RDS).
- **Database driver:** `pg` (`node-postgres`) with connection pooling and TLS verification in [app/api/src/db/pool.ts](../app/api/src/db/pool.ts).
- **Migration runner:** Transactional SQL runner in [app/api/src/db/migrate.ts](../app/api/src/db/migrate.ts) tracking applied files in `schema_migrations`.
- **Applied migrations:** `001_create_users_table.sql`, `002_create_sessions_table.sql`, and `003_create_tasks_table.sql` under [database/migrations/](migrations/).
- **Seed scripts:** Deferred until Stage 3/4 when authentication and task APIs are implemented.

See [ADR 0003](../docs/implementation/decisions/0003-neon-postgresql-and-data-model.md) and the [Stage 2 Implementation Guide](../docs/implementation/architecture/02-database-and-persistence.md) for full details.
