-- ==============================================================================
-- Aprovisionamiento inicial de CondominioSystems en el contenedor `postgres_db`
-- Uso:
--   docker exec -i postgres_db psql -U postgres -v app_password="'TuClaveSegura'" < docker/postgres/init-condominio.sql
-- ==============================================================================

SELECT format('CREATE ROLE condo_app WITH LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'condo_app')
\gexec

SELECT 'CREATE DATABASE condominio_systems OWNER condo_app ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'condominio_systems')
\gexec

\c condominio_systems

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO condo_app;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;
