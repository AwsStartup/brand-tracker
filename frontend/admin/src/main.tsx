import React,{Component,type ReactNode} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Button} from '@/components/ui/button';
import {AdminShell} from './AdminShell';
import {RecordTable} from './RecordTable';
import {ConfigurationCenter} from './ConfigurationCenter';
import type {ConfigurationCenterProps} from './configuration-contracts';
import {RecoveryOperations} from './RecoveryOperations';
import type {RecoveryOperationsProps} from './recovery-contracts';
import {CrawlVaultCenter,type CrawlVaultCenterProps} from './CrawlVaultCenter';
import type {AdminShellProps,RecordTableProps} from './contracts';

const tables=new Map<HTMLElement,Root>();
class AdminBoundary extends Component<{children:ReactNode,onExit:()=>void},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<section role="alert"><p>Chưa mở được giao diện quản trị. Hãy tải lại trang để thử lại.</p><Button type="button" onClick={this.props.onExit}>Về không gian thương hiệu</Button></section>:this.props.children;}
}
const api=Object.freeze({
  version:'20261128-metronic95-demo10-v1',
  createConfigurationCenter(host:HTMLElement,props:ConfigurationCenterProps){
    const root=createRoot(host);let disposed=false;
    const update=(next:ConfigurationCenterProps)=>{if(!disposed)flushSync(()=>root.render(<ConfigurationCenter {...next}/>));};
    update(props);return {update,dispose(){if(disposed)return;disposed=true;flushSync(()=>root.unmount());}};
  },
  createRecoveryOperations(host:HTMLElement,props:RecoveryOperationsProps){
    const root=createRoot(host);let disposed=false;
    const update=(next:RecoveryOperationsProps)=>{if(!disposed)flushSync(()=>root.render(<RecoveryOperations {...next}/>));};
    update(props);return {update,dispose(){if(disposed)return;disposed=true;flushSync(()=>root.unmount());}};
  },
  createCrawlVaultCenter(host:HTMLElement,props:CrawlVaultCenterProps){
    const root=createRoot(host);let disposed=false;
    const update=(next:CrawlVaultCenterProps)=>{if(!disposed)flushSync(()=>root.render(<CrawlVaultCenter {...next}/>));};
    update(props);return {update,dispose(){if(disposed)return;disposed=true;flushSync(()=>root.unmount());}};
  },
  createShell(host:HTMLElement,props:AdminShellProps){
    const root=createRoot(host);let disposed=false;
    const update=(next:AdminShellProps)=>{if(!disposed)flushSync(()=>root.render(<AdminBoundary onExit={next.onWorkspace}><AdminShell {...next}/></AdminBoundary>));};
    update(props);return {update,dispose(){if(disposed)return;disposed=true;flushSync(()=>root.unmount());}};
  },
  clearTable(host:HTMLElement){const root=tables.get(host);if(root){tables.delete(host);flushSync(()=>root.unmount());}},
  renderTable(host:HTMLElement,props:RecordTableProps){
    api.clearTable(host);host.replaceChildren();const root=createRoot(host);tables.set(host,root);flushSync(()=>root.render(<RecordTable {...props}/>));
  },
  disposeRecords(){for(const host of [...tables.keys()])api.clearTable(host);}
});
Object.assign(window,{BrandTrackerAdminUi:api});
