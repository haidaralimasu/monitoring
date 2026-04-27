/**
 * Central API config — all URLs are derived from VITE_API_BASE_URL.
 * Only one variable needs to change when switching environments.
 */
const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:4000';

export const API = {
  BASE_URL,
  ERRORS:  `${BASE_URL}/api/errors`,
  HEALTH:  `${BASE_URL}/api/health`,
  REPORT_TRIGGER: `${BASE_URL}/api/report/trigger`,
} as const;
