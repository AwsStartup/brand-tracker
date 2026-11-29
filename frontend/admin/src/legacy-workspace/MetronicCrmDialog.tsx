import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import './metronic-crm-dialog.css';

type DialogKind = 'brand' | 'case' | 'action' | 'evidence';

type FieldConfig = {
  id:string;
  label:string;
  value?:string;
  required?:boolean;
  placeholder?:string;
  maxLength?:number;
  hint?:string;
  hidden?:boolean;
  groupId?:string;
};

type FormField = FieldConfig & (
  | { type:'text'|'url'|'date' }
  | { type:'textarea'; rows:number }
  | { type:'select'; options:{value:string;label:string}[]; onChange?:(value:string)=>void }
);

export interface CrmDialogFormProps {
  kind:DialogKind;
  title:string;
  rows:FormField[][];
  submit:{id:string;label:string;disabled?:boolean;action:()=>void};
  recover:{text:string;action:()=>void;showRevisionDetails?:boolean};
  onClose:()=>void;
  onCreateBrand?:()=>void;
  notice?:string;
}

function Field({field}:{field:FormField}) {
  const {id,label,required,value,maxLength,placeholder,hint,hidden,groupId}=field;
  const props={id,required,defaultValue:value,placeholder,'aria-describedby':hint?id+'-hint':undefined};
  return (
    <div className="crm-form-group" id={groupId} hidden={hidden}>
      <Label className={'crm-form-label'+(required?' is-required':'')} htmlFor={id}>{label}</Label>
      {field.type==='select'?
        <select className="crm-select" {...props} onChange={event=>field.onChange?.(event.currentTarget.value)}>
          {field.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
        </select>:
        field.type==='textarea'?
          <Textarea className="crm-form-textarea" rows={field.rows} maxLength={maxLength} {...props}/>:
          <Input className="crm-form-input" type={field.type} maxLength={maxLength} {...props}/>
      }
      {hint&&<p id={id+'-hint'} className="crm-form-hint">{hint}</p>}
    </div>
  );
}

export function CrmDialogForm({kind,title,rows,submit,recover,onClose,onCreateBrand,notice}:CrmDialogFormProps) {
  const prefix='crm-'+kind;
  return (
    <form method="dialog" noValidate className="bt-crm-metronic-form" onSubmit={event=>{
      event.preventDefault();
      const button=event.currentTarget.querySelector<HTMLButtonElement>('button[type="submit"]');
      if(button&&!button.disabled)submit.action();
    }}>
      <div className="crm-dialog-header">
        <h2 id={prefix+'-dialog-title'}>{title}</h2>
        <Button type="button" variant="outline" mode="icon" size="sm" className="crm-btn crm-btn-secondary crm-btn-sm" aria-label="Đóng" onClick={onClose}>
          <X aria-hidden="true"/>
        </Button>
      </div>
      <div className="crm-dialog-body">
        <div className="crm-alert crm-alert-error" id={prefix+'-dialog-error'} role="alert" aria-atomic="true" hidden/>
        <div className="crm-recovery-box" id={prefix+'-recovery-box'} hidden>
          <p>{recover.text}</p>
          {recover.showRevisionDetails&&<p id={prefix+'-recovery-info'} className="text-xs" role="status"/>}
          <Button type="button" variant="outline" size="sm" className="crm-btn crm-btn-secondary crm-btn-sm" onClick={recover.action}>
            Tải phiên bản mới, giữ bản nháp
          </Button>
        </div>
        {notice&&<p className="crm-user-supplied-tag">{notice}</p>}
        {onCreateBrand&&<div className="crm-alert crm-alert-warning">
          Bạn chưa có thương hiệu nào.
          <Button type="button" variant="outline" size="sm" className="crm-btn crm-btn-secondary crm-btn-sm" onClick={onCreateBrand}>
            <Plus aria-hidden="true"/>Tạo thương hiệu trước
          </Button>
        </div>}
        {rows.map(row=>row.length===1?
          <Field key={row[0].id} field={row[0]}/>:
          <div key={row[0].id} className="crm-form-row">{row.map(field=><Field key={field.id} field={field}/>)}</div>
        )}
      </div>
      <div className="crm-dialog-footer">
        <Button type="button" variant="outline" className="crm-btn crm-btn-secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" id={submit.id} className="crm-btn crm-btn-primary" disabled={submit.disabled}>{submit.label}</Button>
      </div>
    </form>
  );
}
