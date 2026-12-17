-- GPA ACADEMY OS — esquema inicial (escrito a mano, aplicado por src/db/migrate.ts)

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  name          text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'instructor', 'admin')),
  is_example    boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Copia del catálogo versionado en packages/shared, solo para la clave foránea.
-- Si divergen, manda packages/shared.
CREATE TABLE procedures (
  id            text PRIMARY KEY,
  module        text NOT NULL CHECK (module IN ('colgajos', 'suturas')),
  name          text NOT NULL,
  review_status text NOT NULL DEFAULT 'pendiente',
  summary       text NOT NULL DEFAULT '',
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE attempts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  procedure_id        text NOT NULL REFERENCES procedures(id),
  mode                text NOT NULL CHECK (mode IN ('guiado', 'practica', 'evaluacion')),
  status              text NOT NULL DEFAULT 'en-curso' CHECK (status IN ('en-curso', 'completado')),
  started_at          timestamptz NOT NULL DEFAULT now(),
  completed_at        timestamptz,
  duration_seconds    integer,
  score               double precision,
  accuracy            double precision,
  closure             double precision,
  steps_completed     integer,
  steps_total         integer,
  error_count         integer,
  sequence_violations integer,
  help_used           integer,
  is_example          boolean NOT NULL DEFAULT false,
  areas_to_improve    jsonb NOT NULL DEFAULT '[]'::jsonb,
  feedback            jsonb NOT NULL DEFAULT '[]'::jsonb,
  checks              jsonb NOT NULL DEFAULT '[]'::jsonb,
  submission          jsonb
);
CREATE INDEX attempts_user_idx ON attempts (user_id, started_at DESC);
CREATE INDEX attempts_procedure_idx ON attempts (procedure_id);
