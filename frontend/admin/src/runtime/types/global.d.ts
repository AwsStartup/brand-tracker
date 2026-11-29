/* Ambient TypeScript declarations for BrandTracker Standalone Admin Runtime */

type FlexibleAdminDomNode = HTMLElement & Record<string, any>;

interface ParentNode {
  querySelector(selectors: string): any;
  querySelectorAll(selectors: string): NodeListOf<any>;
}

interface Document {
  getElementById(elementId: string): any;
  createElement(tagName: string, options?: ElementCreationOptions): any;
}

interface EventTarget {
  closest?(selectors: string): any;
  id?: string;
  dataset?: DOMStringMap;
  value?: any;
  checked?: boolean;
}

interface Element {
  hidden?: any;
  tabIndex?: number;
  style?: CSSStyleDeclaration;
  dataset?: DOMStringMap;
  focus?(options?: FocusOptions): void;
  click?(): void;
  closest(selectors: string): FlexibleAdminDomNode | null;
  [key: string]: any;
}

interface HTMLElement {
  disabled?: boolean;
  checked?: boolean;
  value?: any;
  open?: boolean;
  close?(returnValue?: string): void;
  showModal?(): void;
  elements?: any;
  options?: any;
  files?: FileList | null;
  name?: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  min?: any;
  max?: any;
  step?: any;
  maxLength?: number;
  pattern?: string;
  colSpan?: number;
  scope?: string;
  inert?: boolean;
  reset?(): void;
}

interface Event {
  detail?: any;
}

interface PromiseConstructor {
  new <T = any>(executor: (resolve: (value?: T | PromiseLike<T>) => void, reject: (reason?: any) => void) => void): Promise<T>;
}

interface Window {
  __btAdminStandalone?: boolean;
  __btAdminConfigKind?: string;
  __btLegacyAdminBridgePromise?: Promise<void>;
  btSessionReady?: boolean;
  businessSession?: any;
  echarts?: any;
  toggleAdminTheme?: () => void;
  setupAdminRecords?: () => void;
  loadAdmin?: () => Promise<any>;
  loadAdminSection?: (section: string) => Promise<any>;
  loadAdminOverviewOnly?: () => Promise<any>;
  loadAdminUsers?: () => Promise<any>;
  loadAdminPlans?: () => Promise<any>;
  loadDiscounts?: () => Promise<any>;
  loadAdminOrders?: () => Promise<any>;
  loadPayments?: () => Promise<any>;
  loadAudit?: () => Promise<any>;
  loadPlans?: () => Promise<any>;
  adminPanel?: (name: string) => void;
  showPage?: (name: string, updateUrl?: boolean) => void;
  refreshRuns?: () => Promise<any>;
  loadSchedules?: () => Promise<any>;
  perform?: (work: () => Promise<any> | any) => Promise<any>;
  BrandTrackerRoutes?: any;
  BrandTrackerAdminUi?: any;
  BrandTrackerAdmin?: any;
  BrandTrackerSkeleton?: any;
  BrandTrackerReactive?: any;
  BrandTrackerMetronic?: any;
  SourceCollection?: any;
  CrawlUrlImport?: any;
  CrawlRecovery?: any;
  CrawlRecoveryView?: any;
  SourceHealthModel?: any;
  SourceHealthView?: any;
  SystemConfigView?: any;
  renderCrawlPreview?: (data: any, mode?: string) => void;
  [key: string]: any;
}

declare var loadAdmin: () => Promise<any>;
declare var loadSchedules: () => Promise<any>;
declare var BrandTrackerRoutes: any;
declare var echarts: any;
