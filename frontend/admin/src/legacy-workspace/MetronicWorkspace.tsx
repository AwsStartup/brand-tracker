import { ChartNoAxesCombined, Database, House, ListChecks, Menu, MessageSquareText, PanelLeftClose, Search, Settings, UserRound, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import '../../metronic/theme.css';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { ReactNode } from 'react';
import { WorkspaceViews } from './WorkspaceViews';
import { WorkspaceMode } from './WorkspaceMode';
import { MetronicNotifications } from './MetronicNotifications';
import { MetronicAccountViews } from './MetronicAccount';
import { BrandCard, Statistics, CaseBoard, CaseTable, type BrandCardProps, type Metric, type BoardProps, type CaseTableProps } from './MetronicCrm';
import { CrmDialogForm, type CrmDialogFormProps } from './MetronicCrmDialog';
import { ConversationCard, RecentConversationCard, FeedbackEmpty, FeedbackAction, type ConversationCardProps, type RecentConversationCardProps, type FeedbackEmptyProps, type FeedbackActionProps } from './MetronicFeedback';
import { CollectionScope, CollectionMetrics, CollectionStatus, CollectionAlert, SourceHealthTable, type CollectionScopeModel, type CollectionMetric, type CollectionStatusProps, type SourceHealthRow } from './MetronicCollection';

const menu = [
  ['brands','Thương hiệu',House],
  ['research','Theo dõi & thu thập',Database],
  ['conversations','Phản hồi',MessageSquareText],
  ['explore','Phân tích',ChartNoAxesCombined],
  ['crm','Vấn đề & hành động',ListChecks],
] as const;

function Sidebar() {
  return (
    <aside id="studio-sidebar" className="metronic-sidebar flex flex-col gap-6">
      <div className="min-h-0 grow overflow-y-auto">
        <p className="metronic-nav-label px-3 mb-3 text-xs font-medium">Không gian làm việc</p>
        <nav id="workspace-primary-nav" className="grid gap-1" aria-label="Điều hướng chính">
          {menu.map(([route,title,Icon])=>(
            <Button asChild key={route} variant="ghost" className="metronic-nav-link justify-start gap-3 w-full">
              <a href={'/'+route} data-route={route} title={title}><Icon aria-hidden="true"/><span>{title}</span></a>
            </Button>
          ))}
        </nav>
        <WorkspaceMode/>
      </div>
      <div className="grid gap-1 mt-auto">
        <Separator className="metronic-sidebar-separator"/>
        <Button asChild variant="ghost" className="metronic-nav-link justify-start gap-3">
          <a href="/pricing" data-route="pricing" title="Gói dịch vụ"><Wallet aria-hidden="true"/><span>Gói dịch vụ</span></a>
        </Button>
        <Button asChild variant="ghost" className="metronic-nav-link justify-start gap-3">
          <a href="/admin" id="admin-nav" data-route="admin" title="Quản trị" hidden><Settings aria-hidden="true"/><span>Quản trị</span></a>
        </Button>
        <Button asChild variant="ghost" className="metronic-nav-link justify-start">
          <a href="/account" id="account-nav" data-route="account" title="Tài khoản">Tài khoản</a>
        </Button>
      </div>
    </aside>
  );
}

function Header(){
  return (
    <header className="studio-toolbar metronic-toolbar flex items-center justify-between gap-3 border-b border-border">
      <div className="toolbar-location flex items-center min-w-0 gap-3">
        <Button id="studio-toggle" type="button" variant="ghost" mode="icon" aria-label="Mở điều hướng" aria-controls="studio-sidebar" aria-expanded="true">
          <Menu aria-hidden="true" className="metronic-menu-open-icon"/>
          <PanelLeftClose aria-hidden="true" className="metronic-menu-close-icon"/>
        </Button>
        <a className="metronic-brand flex shrink-0 items-center gap-3" href="/brands" data-route="brands" aria-label="BrandTracker · Thương hiệu">
          <img src="/brandtracker.svg" width="32" height="32" alt=""/>
          <span className="font-semibold tracking-tight text-lg">BrandTracker</span>
        </a>
        <strong id="studio-route-title" className="metronic-route-title sr-only">Thương hiệu</strong>
      </div>
      <div className="toolbar-actions flex items-center gap-2">
        <Button className="metronic-search" id="quick-search" type="button" variant="outline" aria-label="Tìm nhanh">
          <Search aria-hidden="true"/><span>Tìm nhanh</span><kbd className="text-xs">Ctrl K</kbd>
        </Button>
        <MetronicNotifications/>
        <Button asChild mode="icon" variant="ghost" className="metronic-account-shortcut">
          <a href="/account" data-route="account" aria-label="Tài khoản" title="Tài khoản"><UserRound aria-hidden="true"/></a>
        </Button>
        <Button id="theme-toggle" aria-label="Đổi giao diện sáng tối" type="button" variant="outline" mode="icon"/>
      </div>
    </header>
  );
}

function Footer(){
  return (
    <footer className="metronic-footer flex flex-wrap justify-between gap-2 border-t border-border text-sm text-muted-foreground">
      <span>BrandTracker</span>
      <a href="/account" data-nav="account">Tài khoản &amp; thông báo</a>
    </footer>
  );
}

function Workspace(){
  // The Demo 10 banner spans both the navigation rail and the content pane.
  return (
    <div className="metronic-frame">
      <Header/>
      <Sidebar/>
      <div className="metronic-pane flex grow min-w-0 flex-col bg-background">
        <main id="main" className="metronic-main grow min-w-0"><WorkspaceViews/><MetronicAccountViews/></main>
        <Footer/>
      </div>
      <button id="studio-backdrop" type="button" className="studio-backdrop" aria-label="Đóng điều hướng" hidden/>
    </div>
  );
}

class WidgetHost extends HTMLElement {
  private root?:Root;
  private content:ReactNode;
  setContent(content:ReactNode){this.content=content;if(this.isConnected)this.paint();}
  connectedCallback(){this.paint();}
  disconnectedCallback(){if(!this.isConnected){this.root?.unmount();this.root=undefined;}}
  private paint(){this.root??=createRoot(this);flushSync(()=>this.root!.render(this.content));}
}
customElements.define('bt-metronic-widget',WidgetHost);
function widget(content:ReactNode){
  const host=document.createElement('bt-metronic-widget') as WidgetHost;
  host.setContent(content);
  return host;
}

Object.assign(window,{BrandTrackerMetronic:{
  brandCard:(brand:BrandCardProps)=>widget(<BrandCard {...brand}/>),
  statistics:(metrics:Metric[])=>widget(<Statistics metrics={metrics}/>),
  board:(props:BoardProps)=>widget(<CaseBoard {...props}/>),
  caseTable:(props:CaseTableProps)=>widget(<CaseTable {...props}/>),
  crmDialogForm:(props:CrmDialogFormProps)=>widget(<CrmDialogForm {...props}/>),
  conversationCard:(props:ConversationCardProps)=>widget(<ConversationCard {...props}/>),
  recentConversationCard:(props:RecentConversationCardProps)=>widget(<RecentConversationCard {...props}/>),
  feedbackEmpty:(props:FeedbackEmptyProps)=>widget(<FeedbackEmpty {...props}/>),
  feedbackAction:(props:FeedbackActionProps)=>widget(<FeedbackAction {...props}/>),
  collectionScope:(model:CollectionScopeModel)=>widget(<CollectionScope model={model}/>),
  collectionMetrics:(items:CollectionMetric[])=>widget(<CollectionMetrics items={items}/>),
  collectionStatus:(props:CollectionStatusProps)=>widget(<CollectionStatus {...props}/>),
  collectionAlert:(message:string)=>widget(<CollectionAlert message={message}/>),
  sourceHealthTable:(rows:SourceHealthRow[])=>widget(<SourceHealthTable rows={rows}/>)
}});

const host=document.getElementById('brandtracker-app')!;
flushSync(()=>createRoot(host).render(<Workspace/>));
const syncTheme=()=>{
  document.documentElement.classList.toggle('dark',document.documentElement.dataset.theme==='dark');
};
syncTheme();
new MutationObserver(syncTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

