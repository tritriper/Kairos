import type { Opportunity } from './opportunity.ts';

/** How a source can be fetched. Technical only: the terms of use never change it. */
export type SourceStatus = 'automatic' | 'once' | 'locked' | 'failed';

/** What the *Sources* page needs to describe a source. Written in French, shown as is. */
export interface SourceDescription {
  /** Folder name. Never change it: identifiers and tokens hang on it. */
  id: string;
  /** Name of the site, shown on every opportunity. */
  name: string;
  /** For the *Sources* page and the list of what fails, when `name` is not clear or when several sources read the same site. */
  title?: string;
  /** Home page of the site. */
  site: string;
  /** What it brings, in one sentence. */
  gives: string;
  status: SourceStatus;
  /** Useful sentences of the terms, quoted in their language. The maintainer decides. */
  terms: { quote: string; url: string }[];
  /** Why the site must agree first. « Tout activer » leaves such a source off; the maintainer can still turn it on. */
  askFirst?: string;
  /** `locked` only: how the maintainer gets the token, and the fields to paste it in. */
  unlock?: { url: string; steps: string[]; fields: SecretField[] };
  /** `once` only: the file to download, then import. */
  file?: { url: string | null; steps: string[]; accept: string };
  /** `failed` only: what was tried, and the error. */
  tried?: string[];
}

export interface SecretField {
  name: string;
  label: string;
  /** `text` for a user name. Neither is ever shown again; only a `password` is masked in errors and data. */
  kind: 'password' | 'text';
}

export interface Rejection {
  reason: string;
  count: number;
  example: string;
}

/** A source as the *Sources* page sees it. Never holds a token. */
export interface SourceView extends SourceDescription {
  enabled: boolean;
  /** False when a token field is still empty. */
  unlocked: boolean;
  activity: 'idle' | 'queued' | 'running';
  everyHours: number | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  count: number;
  rejected: Rejection[];
}

/** Result of « Tester ». */
export interface TestReport {
  error: string | null;
  read: number;
  kept: number;
  rejected: Rejection[];
  /** For each optional field, how many of the kept items have it. */
  fields: { name: OptionalField; filled: number }[];
  example: Opportunity | null;
}

export type OptionalField =
  | 'summary' | 'position' | 'hours' | 'minutes' | 'price' | 'interest' | 'details' | 'officialUrl';
