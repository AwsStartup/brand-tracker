import { useRef } from 'react';
import { Building2, CircleCheck, Clock3, Flag, GripVertical, Info } from 'lucide-react';
import { Alert, AlertIcon } from '@/components/ui/alert';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, CardToolbar } from '@/components/ui/card';
import { Kanban, KanbanBoard, KanbanColumn, KanbanColumnContent, KanbanItem, KanbanItemHandle, type KanbanMoveEvent } from '@/components/ui/kanban';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import './metronic-crm.css';

export interface Metric {
  label:string;
  value:string;
  tone:string;
  icon:string;
}

export interface BrandCardProps {
  id:string;
  name:string;
  kind:string;
  website:string|null;
  description:string;
  openCases:number;
  identity:()=>void;
  cases:()=>void;
  edit:()=>void;
}

export function BrandCard({id,name,kind,website,description,openCases,identity,cases,edit}:BrandCardProps) {
  const monogram=name.match(/[\p{L}\p{N}]/u)?.[0]?.toLocaleUpperCase('vi')||'B';
  return (
    <Card role="article" className="crm-brand-card crm-metronic-card" data-brand-id={id}>
      <CardHeader>
        <div aria-hidden="true" className="flex size-11 items-center justify-center rounded-lg bg-accent text-lg font-semibold text-accent-foreground">{monogram}</div>
        <CardToolbar><Badge variant="secondary" size="sm">{kind}</Badge></CardToolbar>
      </CardHeader>
      <CardContent className="space-y-2">
        <CardTitle className="crm-brand-name break-words">{name}</CardTitle>
        {website&&<a className="crm-brand-website break-all" href={website} target="_blank" rel="noopener noreferrer">{website}</a>}
        {description&&<CardDescription className="crm-brand-desc">{description}</CardDescription>}
        <div className="crm-brand-cases-stat w-fit rounded-lg border border-dashed px-3 py-2 text-sm">{openCases} vấn đề đang mở</div>
      </CardContent>
      <CardFooter className="crm-brand-card-bottom flex-wrap gap-2 py-2">
        <Button variant="outline" size="sm" type="button" aria-label={'Nhận diện thương hiệu: '+name} onClick={identity}>Nhận diện</Button>
        <Button variant="outline" size="sm" type="button" onClick={cases}>Xem vấn đề</Button>
        <Button variant="outline" size="sm" type="button" onClick={edit}>Chỉnh sửa</Button>
      </CardFooter>
    </Card>
  );
}

const metricIcons:Record<string,typeof Flag>={flag:Flag,time:Clock3,'check-circle':CircleCheck,shop:Building2};

export function Statistics({metrics}:{metrics:Metric[]}) {
  return <div className="crm-kpi-grid">{metrics.map(({label,value,tone,icon})=>{
    const Icon=metricIcons[icon]||Info;
    return <Card key={label} className={'crm-kpi-card crm-metronic-card '+tone}>
      <CardContent className="space-y-2">
        <Icon aria-hidden="true" className="size-5 text-primary"/>
        <div className="crm-kpi-value text-2xl font-semibold tabular-nums">{value}</div>
        <div className="crm-kpi-label text-sm text-muted-foreground">{label}</div>
      </CardContent>
    </Card>;
  })}</div>;
}

interface Issue {
  id:string;
  brand:string;
  title:string;
  stage:string;
  priority:string;
  priorityClass:string;
  due:string;
  overdue:boolean;
  actions:string;
  selected:boolean;
}

interface Stage {
  key:string;
  label:string;
  badge:string;
}

export interface BoardProps {
  notice:string;
  stages:Stage[];
  issues:Issue[];
  open:(id:string)=>void;
  change:(id:string,stage:string,select:HTMLSelectElement)=>void;
}

const badgeByStage:Record<string,BadgeProps['variant']>={New:'secondary',InProgress:'primary',Waiting:'warning',Resolved:'success'};
const badgeByPriority:Record<string,BadgeProps['variant']>={'crm-priority-high':'warning','crm-priority-critical':'destructive'};
const unchangedOrder=()=>{};
const issueId=(issue:Issue)=>issue.id;

interface CaseTableRow {
  id:string;
  title:string;
  brand:string;
  brandKind:string;
  stage:string;
  stageBadge:{label:string;className:string};
  priorityBadge:{label:string;className:string};
  due:string;
  overdue:boolean;
  progress:string;
  evidence:string;
  selected:boolean;
}

export interface CaseTableProps {
  rows:CaseTableRow[];
  open:(id:string)=>void;
}

export function CaseTable({rows,open}:CaseTableProps) {
  return (
    <Table className="crm-table">
      <TableCaption>Danh sách vấn đề thương hiệu</TableCaption>
      <TableHeader>
        <TableRow>
          {['Vấn đề','Thương hiệu','Giai đoạn','Mức độ','Hạn xử lý','Tiến độ','Thao tác'].map(label=>
            <TableHead key={label} scope="col">{label}</TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(row=><TableRow key={row.id} data-case-id={row.id} className={row.selected?'is-selected':undefined} onClick={()=>open(row.id)}>
          <TableCell>
            <div className="crm-cell-title">
              <span className="crm-cell-title-text">{row.title}</span>
              <span className="crm-cell-id">ID: {row.id.slice(0,8)}</span>
            </div>
          </TableCell>
          <TableCell>
            <div className="crm-cell-brand">
              <span className="font-medium">{row.brand}</span>
              <Badge appearance="light" variant="secondary" size="sm" className="crm-badge crm-kind-badge">{row.brandKind}</Badge>
            </div>
          </TableCell>
          <TableCell>
            <Badge appearance="light" variant={badgeByStage[row.stage]} size="sm" className={'crm-badge '+row.stageBadge.className}>{row.stageBadge.label}</Badge>
          </TableCell>
          <TableCell>
            <Badge appearance="light" variant={badgeByPriority[row.priorityBadge.className]||'secondary'} size="sm" className={'crm-badge '+row.priorityBadge.className}>{row.priorityBadge.label}</Badge>
          </TableCell>
          <TableCell><span className={'crm-cell-due'+(row.overdue?' is-overdue':'')}>{row.due}</span></TableCell>
          <TableCell>
            <div className="crm-cell-progress">
              <span>{row.progress}</span>
              <span className="crm-table-evidence">{row.evidence}</span>
            </div>
          </TableCell>
          <TableCell>
            <Button variant="outline" size="sm" type="button" className="crm-btn crm-btn-secondary crm-btn-sm"
              aria-label={'Mở chi tiết vấn đề: '+row.title} onClick={event=>{event.stopPropagation();open(row.id);}}>
              Mở chi tiết
            </Button>
          </TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  );
}

export function CaseBoard({notice,stages,issues,open,change}:BoardProps) {
  const selectors=useRef(new Map<string,HTMLSelectElement>());
  const columns:Record<string,Issue[]>=Object.fromEntries(stages.map(stage=>[stage.key,[]]));
  for(const issue of issues)columns[issue.stage]?.push(issue);

  function move({event,activeContainer,overContainer}:KanbanMoveEvent) {
    const id=String(event.active.id);
    const select=selectors.current.get(id);
    // The stage selector and drag share the existing write, permission and revision guards.
    // Neither input reorders cards within a stage because the API owns sort order.
    if(activeContainer!==overContainer&&select&&!select.disabled)change(id,overContainer,select);
  }
  return <>
    <Alert role="status" className="crm-board-notice" appearance="light" variant="info">
      <AlertIcon><Info aria-hidden="true"/></AlertIcon><span>{notice}</span>
    </Alert>
    <Kanban value={columns} onValueChange={unchangedOrder} getItemValue={issueId} onMove={move}>
      <KanbanBoard className="crm-board-columns">
        {stages.map(({key,label,badge})=>{
          const rows=columns[key];
          return <KanbanColumn key={key} value={key} className="crm-board-column">
            <CardHeader className="crm-column-header">
              <Badge size="sm" className={'crm-badge '+badge} variant={badgeByStage[key]} appearance="light">{label}</Badge>
              <span className="crm-column-count">{rows.length}</span>
            </CardHeader>
            <KanbanColumnContent value={key} className="crm-column-cards">
              {rows.length===0&&<div className="crm-board-empty">Không có mục nào</div>}
              {rows.map(issue=>
                <KanbanItem key={issue.id} value={issue.id} asChild>
                  <Card data-case-id={issue.id} className={'crm-card crm-metronic-card'+(issue.selected?' is-selected':'')} tabIndex={-1} role="group" aria-label={issue.title} onClick={()=>open(issue.id)}>
                    <div className="crm-card-top">
                      <span>{issue.brand}</span>
                      <Badge size="sm" className={'crm-badge '+issue.priorityClass} variant={badgeByPriority[issue.priorityClass]||'secondary'} appearance="light">{issue.priority}</Badge>
                      <KanbanItemHandle asChild>
                        <Button className="bt-kanban-handle touch-none" type="button" variant="ghost" mode="icon" size="sm" aria-label={'Kéo vấn đề: '+issue.title} onClick={event=>event.stopPropagation()}><GripVertical aria-hidden="true"/></Button>
                      </KanbanItemHandle>
                    </div>
                    <h4 className="crm-card-title">{issue.title}</h4>
                    <small className="bt-case-reference">ID · {issue.id}</small>
                    <div className="crm-card-meta"><span className={issue.overdue?'crm-cell-due is-overdue':''}>{issue.due}</span><span>{issue.actions}</span></div>
                    <div className="crm-card-controls" onClick={event=>event.stopPropagation()}>
                      <select className="crm-card-stage-select"
                        ref={node=>{if(node)selectors.current.set(issue.id,node);else selectors.current.delete(issue.id);}}
                        aria-label={'Chuyển giai đoạn cho vấn đề: '+issue.title}
                        defaultValue={issue.stage}
                        onChange={event=>change(issue.id,event.currentTarget.value,event.currentTarget)}>
                        {stages.map(stage=><option key={stage.key} value={stage.key}>{stage.label}</option>)}
                      </select>
                      <Button variant="outline" size="sm" type="button" aria-label={'Mở chi tiết vấn đề: '+issue.title} onClick={()=>open(issue.id)}>Chi tiết</Button>
                    </div>
                  </Card>
                </KanbanItem>
              )}
            </KanbanColumnContent>
          </KanbanColumn>;
        })}
      </KanbanBoard>
    </Kanban>
  </>;
}
