export type ErrorType = 'runtime' | 'unhandled-rejection' | 'network' | '404' | 'wallet' | 'async';

export interface ErrorPayload {
  message: string;
  stack?: string;
  url: string;
  timestamp: string;
  type: ErrorType;
  metadata?: Record<string, unknown>;
  fingerprint?: string;
  sessionId?: string;
}

export interface ErrorMonitorConfig {
  /** Backend endpoint URL. Default: '/api/errors' */
  endpoint: string;
  /** Enable/disable the monitor. Default: true */
  enabled: boolean;
  /** Catch window.onerror (runtime errors). Default: true */
  catchRuntimeErrors: boolean;
  /** Catch unhandled promise rejections. Default: true */
  catchUnhandledRejections: boolean;
  /** Catch 404 navigation. Default: true */
  catch404: boolean;
  /** Catch failed fetch/XHR requests. Default: true */
  catchNetworkErrors: boolean;
  /** Extra metadata to attach to every error. */
  metadata?: Record<string, unknown>;
  /** Session identifier for grouping errors per user session. */
  sessionId?: string;
  /** Client-side dedup window in ms. Default: 5000 */
  dedupWindowMs: number;
}

import { API } from '../config';

export const DEFAULT_CONFIG: ErrorMonitorConfig = {
  endpoint: API.ERRORS,
  enabled: true,
  catchRuntimeErrors: true,
  catchUnhandledRejections: true,
  catch404: true,
  catchNetworkErrors: true,
  dedupWindowMs: 5000,
};
