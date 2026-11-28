import type {QualityPreviewInput,QualityPreviewResult} from './quality-contracts';
export type ConfigAction = 'validate'|'draft'|'publish'|'rollback';
export interface ConfigField { key:string; label:string; type:'number'|'text'|'textarea'|'secret'|'select'|'boolean'; value:unknown; help?:string; min?:number|null; max?:number|null; step?:number|null; options?:{value:string;label:string}[]|null; }
export interface ConfigHistory { revision:number; createdUtc:string; state:string; hash:string; restoredFrom?:number|null; }
export interface ConfigGroup { kind:string; title:string; description:string; applyMode:string; status:string; revision:number; hash:string; fields:ConfigField[]; history:ConfigHistory[]; }
export interface ConfigurationCenterProps { groups:ConfigGroup[]; selectedKind?:string; theme:'light'|'dark'; busy:boolean; error:string; message:string; onAction:(kind:string,action:ConfigAction,input:{expectedRevision:number;values?:Record<string,unknown>;targetRevision?:number})=>Promise<void>; onRefresh:()=>Promise<void>; onQualityPreview?:(input:QualityPreviewInput)=>Promise<QualityPreviewResult>; }
