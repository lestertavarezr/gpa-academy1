import { boolean, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['student', 'instructor', 'admin'] }).notNull().default('student'),
  isExample: boolean('is_example').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const procedures = pgTable('procedures', {
  id: text('id').primaryKey(),
  module: text('module', { enum: ['colgajos', 'suturas'] }).notNull(),
  name: text('name').notNull(),
  reviewStatus: text('review_status').notNull().default('pendiente'),
  summary: text('summary').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const attempts = pgTable('attempts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  procedureId: text('procedure_id').notNull().references(() => procedures.id),
  mode: text('mode', { enum: ['guiado', 'practica', 'evaluacion'] }).notNull(),
  status: text('status', { enum: ['en-curso', 'completado'] }).notNull().default('en-curso'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationSeconds: integer('duration_seconds'),
  score: doublePrecision('score'),
  accuracy: doublePrecision('accuracy'),
  closure: doublePrecision('closure'),
  stepsCompleted: integer('steps_completed'),
  stepsTotal: integer('steps_total'),
  errorCount: integer('error_count'),
  sequenceViolations: integer('sequence_violations'),
  helpUsed: integer('help_used'),
  isExample: boolean('is_example').notNull().default(false),
  areasToImprove: jsonb('areas_to_improve').$type<string[]>().notNull().default([]),
  feedback: jsonb('feedback').$type<string[]>().notNull().default([]),
  checks: jsonb('checks').$type<unknown[]>().notNull().default([]),
  submission: jsonb('submission').$type<unknown>(),
}, (t) => ({ userIdx: index('attempts_user_idx').on(t.userId, t.startedAt) }));

export type User = typeof users.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
