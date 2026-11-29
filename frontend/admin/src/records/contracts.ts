export type AdminPage = 'overview'|'customers'|'plans'|'orders'|'payments'|'audit'|'operations'|'system-config'|'collection'|'measurement'|'ai-calls'|'email'|'widgets';
export interface AdminShellProps {
 page: AdminPage; title: string; description: string; userName: string;
 theme: 'light'|'dark'; busy: boolean; message: string; error: string;
 onNavigate: (page:AdminPage)=>void; onWorkspace:()=>void; onAccount:()=>void;
 onTheme:()=>void; onRefresh:()=>Promise<void>; onSlotsReady:()=>void;
}
export type RecordValue = string|number|HTMLElement|null|undefined;
export interface AdminRecord { id:string; cells:RecordValue[]; }
export interface RecordTableProps { caption:string; columns:string[]; rows:AdminRecord[]; emptyText?:string; }
