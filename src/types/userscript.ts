export type UserscriptRunAt =
  | 'document-start'
  | 'document-end'
  | 'document-idle'
  | 'document-body';

export type UserscriptGrant =
  | 'none'
  | 'GM_xmlhttpRequest'
  | 'GM_getValue'
  | 'GM_setValue'
  | 'GM_deleteValue'
  | 'GM_listValues'
  | 'GM_addStyle'
  | 'GM_log'
  | 'GM_notification'
  | 'GM_openInTab'
  | 'GM_getResourceURL'
  | 'unsafeWindow';

export type UserscriptSourceOrigin = 'manual' | 'imported' | 'updated_from_url' | 'bundled';

export interface UserscriptResourceEntry {
  name: string;
  url: string;
}

export interface UserscriptMeta {
  name: string;
  namespace: string;
  version: string;
  description: string;
  author: string;
  matches: string[];
  includes: string[];
  excludes: string[];
  runAt: UserscriptRunAt;
  grants: UserscriptGrant[];
  requires: string[];
  resources: UserscriptResourceEntry[];
  noframes: boolean;
  icon?: string;
  homepage?: string;
  downloadURL?: string;
  updateURL?: string;
  rawHeader: string;
}

export interface UserscriptValidationWarning {
  level: 'warning' | 'danger' | 'info';
  code: string;
  message: string;
}

export interface UserscriptRecord {
  id: string;
  name: string;
  namespace: string;
  version: string;
  enabled: boolean;
  metadata: UserscriptMeta;
  sourceCode: string;
  createdAt: number;
  updatedAt: number;
  lastRunAt: number | null;
  runCount: number;
  sourceOrigin: UserscriptSourceOrigin;
  lastError?: string;
}

export interface UserscriptLogEntry {
  id: string;
  scriptId: string;
  scriptName: string;
  level: 'log' | 'info' | 'warn' | 'error';
  message: string;
  url?: string;
  timestamp: number;
}

export interface UserscriptSettings {
  globalEnabled: boolean;
  enableInjection: boolean;
  enforceHttpsOnly: boolean;
  routeConsoleToGmLog: boolean;
  showSandboxedScripts: boolean;
  enableDebugging: boolean;
  updateCheckInterval: 'manual' | 'hourly' | 'daily' | 'weekly';
  tabSize: 2 | 4;
  language: 'id' | 'en';
}

export interface UserscriptUpdateInfo {
  scriptId: string;
  scriptName: string;
  currentVersion: string;
  remoteVersion: string;
  updateUrl: string;
  sourceCode: string;
  metadata: UserscriptMeta;
  hasUpdate: boolean;
  error?: string;
}

export interface UserscriptCachedResource {
  url: string;
  contentType: string;
  data: string; // JS text for @require, data URL for @resource
  fetchedAt: number;
}

export interface GmXhrDetails {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
  url: string;
  headers?: Record<string, string>;
  data?: string;
  timeout?: number;
  responseType?: 'text' | 'json' | 'arraybuffer' | 'blob';
  onload?: (res: GmXhrResponse) => void;
  onerror?: (err: { error: string; status?: number }) => void;
  ontimeout?: () => void;
  onprogress?: (ev: { loaded: number; total: number; lengthComputable: boolean }) => void;
}

export interface GmXhrResponse {
  status: number;
  statusText: string;
  finalUrl: string;
  responseHeaders: string;
  responseText: string;
  response: unknown;
}
