/* Ambient TypeScript declarations for BrandTracker Web Product & Shared Runtime Contracts */

interface RouteResolution {
  route: string;
  page: string;
  section: string;
  mode: string;
  title: string;
  path: string;
  adminPage?: string;
  crmTab?: 'brands' | 'cases';
  authView?: 'signin' | 'signup' | 'reset';
  threadId?: string | null;
  orderId?: string | null;
}

interface BusinessUserSummary {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Member' | 'BusinessUser' | string;
  disabled?: boolean;
}

interface WorkspaceContextSummary {
  id: string;
  name: string;
  role: string;
  isOwner: boolean;
  permissions?: string[];
}

interface BusinessSessionState {
  enabled: boolean;
  realtimeEnabled?: boolean;
  user: BusinessUserSummary | null;
  entitlement?: {
    plan: string;
    used: number;
    limit: number;
    end?: string;
  } | null;
  activeWorkspace?: WorkspaceContextSummary | null;
  workspaces?: WorkspaceContextSummary[];
}

interface BrandTrackerSkeletonApi {
  block(cls?: string, style?: string): HTMLElement;
  dashboard(): HTMLElement;
  crmBrands(count?: number): HTMLElement;
  crmTable(rows?: number): HTMLElement;
  crmBoard(): HTMLElement;
  conversationList(rows?: number): HTMLElement;
  threadDetail(): HTMLElement;
  issueRadar(): HTMLElement;
  topicMonitor(): HTMLElement;
  adminTable(rows?: number, cols?: number): HTMLElement;
  adminMetrics(cards?: number, rows?: number): HTMLElement;
  adminBootShell(): HTMLElement;
  mount(host: Element | string | null, element: HTMLElement): HTMLElement | null;
  reveal(host: Element | string | null): void;
}

type FlexibleDomNode = HTMLElement & Record<string, any>;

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

interface Node {
  classList?: DOMTokenList;
  dataset?: DOMStringMap;
  querySelector?(selectors: string): any;
}

interface Element {
  hidden?: any;
  tabIndex?: number;
  style?: CSSStyleDeclaration;
  dataset?: DOMStringMap;
  offsetParent?: Element | null;
  selectionStart?: number | null;
  selectionEnd?: number | null;
  focus?(options?: FocusOptions): void;
  click?(): void;
  closest(selectors: string): FlexibleDomNode | null;
  [key: string]: any;
}

interface HTMLElement {
  disabled?: boolean;
  checked?: boolean;
  value?: any;
  open?: boolean;
  close?(returnValue?: string): void;
  showModal?(): void;
  showPopover?(): void;
  hidePopover?(): void;
  elements?: any;
  options?: any;
  files?: FileList | null;
  name?: string;
  type?: string;
  placeholder?: string;
  readOnly?: boolean;
  required?: boolean;
  min?: any;
  max?: any;
  step?: any;
  maxLength?: number;
  rows?: number;
  pattern?: string;
  selected?: boolean;
  href?: string;
  target?: string;
  rel?: string;
  download?: string;
  src?: string;
  alt?: string;
  width?: any;
  height?: any;
  colSpan?: number;
  scope?: string;
  inert?: boolean;
  requestSubmit?(): void;
  reset?(): void;
}

interface Event {
  detail?: any;
}

interface Error {
  status?: number;
  problem?: any;
  code?: string;
}

interface URLSearchParamsConstructor {
  new (init?: string[][] | Record<string, any> | string | URLSearchParams): URLSearchParams;
}

interface PromiseConstructor {
  new <T = any>(executor: (resolve: (value?: T | PromiseLike<T>) => void, reject: (reason?: any) => void) => void): Promise<T>;
}

interface MapConstructor {
  new (): Map<any, any>;
  new <K, V>(entries?: readonly (readonly [K, V])[] | null): Map<K, V>;
}

interface SetConstructor {
  new (values?: readonly any[] | null): Set<any>;
  new <T>(values?: readonly T[] | null): Set<T>;
}

interface ObjectConstructor {
  entries(o: any): [string, any][];
  values(o: any): any[];
  fromEntries(entries: Iterable<readonly any[]>): Record<string, any>;
}

interface JSON {
  parse(text: any, reviver?: (this: any, key: string, value: any) => any): any;
}

interface Window {
  businessSession?: BusinessSessionState;
  btSessionReady?: boolean;
  BrandTrackerRoutes: {
    routes: readonly string[] | string[];
    resolve(target?: string | null): RouteResolution;
    resolveLocation(loc: { pathname?: string; hash?: string; search?: string }): RouteResolution;
    [key: string]: any;
  };
  BrandTrackerReactive?: {
    markFresh(scope: string): void;
    markDirty(...scopes: string[]): void;
    invalidateForMutation(path: string, method?: string): void;
    syncRealtimeStream(): void;
    refreshActiveRoute(routeInfo: RouteResolution, force?: boolean): Promise<void>;
  };
  BrandTrackerSkeleton?: BrandTrackerSkeletonApi;
  BrandTrackerMotion?: {
    begin(host: Element | string | null, opts?: Record<string, any>): { finish(opts?: Record<string, any>): void; dispose(): void };
    reveal(target: Element | string | null): void;
    disposeAll(): void;
  };
  BrandTrackerCrm?: {
    mount(): void;
    unmount(): void;
    setSection(section?: string): void;
    reload(force?: boolean): any;
    openCase(id: string): any;
  };
  BrandTrackerAdmin?: {
    navigate(page: string): boolean;
  };
  BrandTrackerAdminUi?: Record<string, any>;
  BrandTrackerMetronic?: Record<string, any>;
  BrandTrackerAccountUi?: Record<string, any>;
  BrandTrackerBilling?: Record<string, any>;
  BrandTrackerAuthUi?: Record<string, any>;
  BrandTrackerAccountNotifications?: Record<string, any>;
  BrandTrackerFeatures?: Record<string, any>;
  BrandTrackerMode?: Record<string, any>;
  BrandTrackerGoldenFlow?: Record<string, any>;
  BrandTrackerQuickInsight?: Record<string, any>;
  BrandTrackerDemo10Dashboard?: Record<string, any>;
  BrandTrackerDemo10Showcase?: Record<string, any>;
  ThreadEvidenceWorkspace?: Record<string, any>;
  CrawlRecovery?: Record<string, any>;
  SourceCollection?: Record<string, any>;
  [key: string]: any;
}

declare var module: { exports: any } | undefined;
declare var exports: Record<string, any> | undefined;
declare function require(id: string): any;

declare var BrandTrackerRoutes: Window['BrandTrackerRoutes'];
declare var BrandTrackerSkeleton: BrandTrackerSkeletonApi | undefined;
declare var ProcessingStudio: any;
declare var ThreadReader: any;
declare var SourceCollection: any;
declare var SourceGateHint: any;
declare var CollectionIdentity: any;
declare var CollectionResultView: any;
declare var CollectionResultModel: any;
declare var CollectionSearchOptions: any;
declare var CollectionWorkspaceView: any;
declare var ThreadEvidenceWorkspace: any;
declare function renderConversationResults(items: any[]): void;
declare function renderEngagement(...args: any[]): any;
declare var SourceHealthView: any;
declare var SourceHealthModel: any;
declare var CrawlRecoveryView: any;
declare var SystemConfigView: any;
declare var ConversationWorkspaceView: any;
declare var FeedbackReviewView: any;
declare var EvidenceSelectionModel: any;
declare var EvidenceSelectionView: any;
declare var GraphExplorerView: any;
declare var GraphWorkbenchView: any;
declare var GraphWorkbench: any;
declare var GraphReviewModel: any;
declare var GraphReviewView: any;
declare var GraphReviewController: any;
declare var GraphLabModel: any;
declare var GraphLabView: any;
declare var GraphDataLab: any;
declare var GraphAnalytics: any;
declare var GraphLens: any;
declare var GraphMotion: any;
declare var GraphMotion3D: any;
declare var GraphPostPicker: any;
declare var GraphRenderer: any;
declare var GraphWorkspace: any;
declare var TopicComparisonData: any;
declare var echarts: any;
declare var ApexCharts: any;
declare var FullCalendar: any;
declare var d3: any;
declare var ForceGraph3D: any;
declare var gsap: any;
declare var hostUrl: string;
