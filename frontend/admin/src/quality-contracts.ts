export interface QualitySample {id:string;text:string;parentId?:string|null;likes?:number|null;author?:string|null;}
export interface QualityPreviewInput {expectedRevision:number;values:Record<string,unknown>;title:string;samples:QualitySample[];limit:number;}
export interface QualityPreviewRow {id:string;text:string;beforePriority:number;afterPriority:number;beforeRank:number;afterRank:number;beforeSelected:boolean;afterSelected:boolean;roles:string[];contextComplete:boolean;}
export interface QualityPreviewResult {revision:number;currentHash:string;candidateHash:string;observed:number;selectedBefore:number;selectedAfter:number;entered:number;left:number;rows:QualityPreviewRow[];status:string;}
export interface QualityComparisonProps {revision:number;values:Record<string,unknown>;busy:boolean;onPreview:(input:QualityPreviewInput)=>Promise<QualityPreviewResult>;}
