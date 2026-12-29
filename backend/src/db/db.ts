import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const startupMigrations = [
  "ALTER TABLE applicants ADD COLUMN IF NOT EXISTS has_paid_cv boolean DEFAULT false;",
  "ALTER TABLE applicants ADD COLUMN IF NOT EXISTS free_cv_downloads_used integer NOT NULL DEFAULT 0;",
  "ALTER TABLE applicants ADD COLUMN IF NOT EXISTS free_cover_letter_downloads_used integer NOT NULL DEFAULT 0;",
  "ALTER TABLE applicants ADD COLUMN IF NOT EXISTS cover_letter_paid_until timestamp;",
  "ALTER TABLE applicants ADD COLUMN IF NOT EXISTS has_paid_docx boolean NOT NULL DEFAULT false;",
  "ALTER TABLE applicants ADD COLUMN IF NOT EXISTS docx_paid_at timestamp;",
  `CREATE TABLE IF NOT EXISTS cover_letters (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_id uuid NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category text NOT NULL,
    title text NOT NULL,
    sender_name text NOT NULL,
    sender_email text,
    sender_phone text,
    sender_address text,
    recipient_name text,
    recipient_title text,
    organization text,
    target_role_or_program text,
    context_input text,
    tone text DEFAULT 'professional',
    subject_line text,
    content text NOT NULL,
    metadata jsonb,
    created_at timestamp DEFAULT now(),
    updated_at timestamp DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS download_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    applicant_id uuid REFERENCES applicants(id) ON DELETE SET NULL,
    document_type text NOT NULL,
    format text NOT NULL,
    category text NOT NULL,
    document_id text,
    is_free boolean NOT NULL DEFAULT false,
    access_tier text NOT NULL DEFAULT 'free',
    created_at timestamp DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS announcements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subject text NOT NULL,
    heading text,
    body text NOT NULL,
    type text NOT NULL DEFAULT 'standard',
    button_text text,
    button_url text,
    sent_count integer DEFAULT 0,
    failed_count integer DEFAULT 0,
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamp DEFAULT now()
  );`,
];

for (const sqlStmt of startupMigrations) {
  pool.query(sqlStmt).catch((err) => {
    console.log("DB init check note:", err.message);
  });
}

export const db = drizzle(pool, { schema });
