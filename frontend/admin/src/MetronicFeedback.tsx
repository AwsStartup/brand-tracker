import { ArrowRight, Inbox } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import './metronic-feedback.css';

export interface ConversationCardProps {
  title:string;
  source:string;
  community?:string;
  metrics:{label:string;value:string}[];
}

export function ConversationCard({title,source,community,metrics}:ConversationCardProps) {
  return (
    <Card className="metronic-feedback-card min-w-0">
      <details className="conversation-card">
        <summary>
          <div className="conversation-heading">
            <div className="metronic-feedback-badges">
              {source&&<Badge className="metronic-feedback-source" appearance="light" variant="primary" size="sm">{source}</Badge>}
              {community&&<Badge appearance="outline" variant="outline" size="sm">{community}</Badge>}
            </div>
            <CardTitle className="pt-2">{title}</CardTitle>
          </div>
          <div className="conversation-key-metrics">
            {metrics.map(({label,value})=><div className="conversation-key-metric" key={label}>
              <strong>{value}</strong><span>{label}</span>
            </div>)}
          </div>
        </summary>
        <div className="conversation-expanded" />
      </details>
    </Card>
  );
}

export interface RecentConversationCardProps {
  title:string;
  source:string;
  community:string;
  snippet:string;
  open:()=>void;
}

export function RecentConversationCard({title,source,community,snippet,open}:RecentConversationCardProps) {
  return (
    <Card className="recent-card metronic-feedback-card metronic-recent-card h-full min-w-0">
      <CardHeader className="metronic-feedback-badges py-3">
        {source&&<Badge className="metronic-feedback-source" appearance="light" variant="primary" size="sm">{source}</Badge>}
        {community&&<Badge appearance="outline" variant="outline" size="sm">{community}</Badge>}
      </CardHeader>
      <CardContent className="space-y-2">
        <CardTitle className="leading-snug [overflow-wrap:anywhere]">{title}</CardTitle>
        <CardDescription className="[overflow-wrap:anywhere]">{snippet}</CardDescription>
      </CardContent>
      <CardFooter className="justify-between gap-2 py-2">
        <span className="text-xs">Nội dung đã thu thập</span>
        <FeedbackAction label="Mở hội thoại" onClick={open} arrow/>
      </CardFooter>
    </Card>
  );
}

export interface FeedbackActionProps {
  label:string;
  onClick?:()=>void;
  route?:string;
  arrow?:boolean;
}

export function FeedbackAction({label,onClick,route,arrow}:FeedbackActionProps) {
  return <Button className="metronic-feedback-action" type="button" variant="outline" size="sm" data-nav={route}
    aria-label={arrow?label+' →':undefined} onClick={onClick}>
    {label}{arrow&&<ArrowRight aria-hidden="true"/>}
  </Button>;
}

export interface FeedbackEmptyProps {
  title:string;
  description?:string;
  home?:boolean;
}

export function FeedbackEmpty({title,description,home}:FeedbackEmptyProps) {
  return (
    <Card className="metronic-feedback-card">
      <CardContent className="flex flex-col items-center gap-3 text-center">
        <Inbox className="size-5 text-muted-foreground" aria-hidden="true"/>
        <CardTitle>{title}</CardTitle>
        {description&&<CardDescription>{description}</CardDescription>}
        {home&&<FeedbackAction label="Thêm nguồn dữ liệu" route="sources" arrow/>}
      </CardContent>
    </Card>
  );
}
