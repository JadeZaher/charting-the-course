import { apiBaseUrl } from './api-base';

const hasMetaEnv = typeof import.meta.env !== 'undefined';

/** Empty in production. The member app's nginx proxies /api on this host. */
export const API_BASE_URL = apiBaseUrl(
  hasMetaEnv ? import.meta.env.VITE_API_URL : undefined,
  hasMetaEnv ? import.meta.env.PROD : false,
);
