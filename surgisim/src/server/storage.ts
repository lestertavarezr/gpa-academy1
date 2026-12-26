import type { PublicDefinition } from '../content/publish';
import type { Procedure } from '../content/schema';
import type { Action, Mode, Status } from '../engine/engine';
import type { Score } from '../scoring/score';
import { memoryStorage } from './memory-storage';
import { supabaseConfig } from './supabase';
import { supabaseStorage } from './supabase-storage';

export interface Version {
  id: string;
  /** With the answers. */
  procedure: Procedure;
  /** Approved by a clinical reviewer. */
  reviewed: boolean;
}
export interface CatalogueEntry {
  definition: Pick<PublicDefinition, 'id' | 'title' | 'specialty' | 'phases'>;
  reviewed: boolean;
}
export interface AttemptSummary {
  id: string;
  procedureId: string;
  title: string;
  mode: Mode;
  status: Status;
  startedAt: number;
  total: number | null;
  passed: boolean | null;
}
export interface StoredAttempt {
  id: string;
  userId: string;
  versionId: string;
  mode: Mode;
  startedAt: number;
  finishedAt: number | null;
  score: Score | null;
  events: { action: Action; at: number }[];
}
export type Final = { status: Exclude<Status, 'in_progress'>; score: Score };

export interface Storage {
  catalogue(): Promise<CatalogueEntry[]>;
  current(procedureId: string): Promise<Version | null>;
  version(id: string): Promise<Version | null>;
  create(userId: string, version: Version, mode: Mode, now: number): Promise<StoredAttempt>;
  /** Any attempt: the caller checks the owner. */
  load(id: string): Promise<StoredAttempt | null>;
  /** False when `seq` is not the next one. */
  append(id: string, seq: number, action: Action, at: number, final: Final | null): Promise<boolean>;
  /** An attempt this person may read: under RLS, also a teacher of its owner. */
  readable(id: string, userId: string): Promise<(StoredAttempt & { owner: string | null }) | null>;
  history(userId: string): Promise<AttemptSummary[]>;
}

export function storage(): Storage {
  const config = supabaseConfig();
  return config ? supabaseStorage(config) : memoryStorage;
}
