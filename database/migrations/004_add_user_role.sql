-- Migration 004: Add backend-enforced user role and restrict admin role to designated email
-- Ensures only sahilrajppm2022@gmail.com can hold the 'admin' role at the database level.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';

UPDATE users
SET role = 'admin'
WHERE LOWER(email) = 'sahilrajppm2022@gmail.com';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_valid_role'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_valid_role CHECK (role IN ('user', 'admin'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_admin_only_designated_email'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_admin_only_designated_email
      CHECK (role <> 'admin' OR LOWER(email) = 'sahilrajppm2022@gmail.com');
  END IF;
END $$;
