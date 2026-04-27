export interface ErrorPayload {
  message: string;
  stack?: string;
  url: string;
  timestamp: string;
  type: 'runtime' | 'unhandled-rejection' | 'network' | '404' | 'wallet' | 'async';
  metadata?: {
    browser?: string;
    os?: string;
    device?: string;
    userAgent?: string;
    screenResolution?: string;
    language?: string;
    [key: string]: unknown;
  };
  fingerprint?: string;
  sessionId?: string;
}

export interface ErrorDocument extends ErrorPayload {
  _id: string;
  ip: string;
  fingerprint: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface GroupedError {
  fingerprint: string;
  message: string;
  count: number;
  firstOccurrence: Date;
  lastOccurrence: Date;
  url: string;
  type: string;
  sampleStack?: string;
  /** Number of distinct sessions affected by this error. */
  affectedSessions: number;
  /** Top browsers that encountered this error (e.g., ["Chrome 125: 40", "Firefox 128: 10"]). */
  topBrowsers: string[];
  /** Top operating systems (e.g., ["Windows 11: 35", "macOS 14.5: 15"]). */
  topOS: string[];
  /** Device type breakdown (e.g., ["desktop: 45", "mobile: 5"]). */
  topDevices: string[];
  /** All distinct page URLs where this error occurred. */
  affectedPages: string[];
}

export interface WeeklyReport {
  totalErrors: number;
  uniqueErrors: number;
  topErrors: GroupedError[];
  periodStart: Date;
  periodEnd: Date;
  /** Breakdown of errors by type across the full period. */
  errorsByType: { type: string; count: number }[];
  /** Total distinct sessions that experienced at least one error. */
  totalAffectedSessions: number;
}
