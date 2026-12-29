// src/scripts/fix-schema.mjs
import { Pool } from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, '../../.env') });

async function fixSchema() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log('🔧 Fixing schema...');

    // Drop and recreate columns
    await pool.query(`
      ALTER TABLE applicants 
      DROP COLUMN IF EXISTS has_paid_cv CASCADE,
      DROP COLUMN IF EXISTS bachs_checkout_id CASCADE,
      DROP COLUMN IF EXISTS bachs_charge_id CASCADE,
      DROP COLUMN IF EXISTS paid_at CASCADE,
      DROP COLUMN IF EXISTS free_cv_downloads_used CASCADE
    `);
    console.log('Dropped existing columns');

    await pool.query(`
      ALTER TABLE applicants 
      ADD COLUMN IF NOT EXISTS has_paid_cv BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS bachs_checkout_id TEXT,
      ADD COLUMN IF NOT EXISTS bachs_charge_id TEXT,
      ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS free_cv_downloads_used INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS free_cover_letter_downloads_used INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cover_letter_paid_until TIMESTAMP,
      ADD COLUMN IF NOT EXISTS has_paid_docx BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS docx_paid_at TIMESTAMP
    `);
    console.log('Ensured applicant payment & download columns');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS cover_letters (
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
      );
      CREATE TABLE IF NOT EXISTS download_logs (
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
      );
      CREATE TABLE IF NOT EXISTS announcements (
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
      );
    `);
    console.log('Ensured cover_letters, download_logs, and announcements tables');

    await pool.query(`
      ALTER TABLE applicants 
      ADD CONSTRAINT unique_bachs_checkout_id UNIQUE (bachs_checkout_id),
      ADD CONSTRAINT unique_bachs_charge_id UNIQUE (bachs_charge_id)
    `);
    console.log('Added constraints');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_applicants_has_paid_cv ON applicants(has_paid_cv);
      CREATE INDEX IF NOT EXISTS idx_applicants_bachs_checkout_id ON applicants(bachs_checkout_id);
      CREATE INDEX IF NOT EXISTS idx_applicants_user_id ON applicants(user_id);
    `);
    console.log('Added indexes');

    console.log('Schema fixed successfully!');
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await pool.end();
  }
}

fixSchema();