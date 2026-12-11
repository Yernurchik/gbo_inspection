import type {
  ReactNode,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
} from 'react';
import { Icon } from './icon';
import { dateFormat, due } from '@/shared/lib/format';
export { Icon };
export function Button({
  children,
  icon,
  variant = '',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; variant?: string }) {
  return (
    <button type="button" className={`btn ${variant} ${className}`} {...props}>
      {icon && <Icon name={icon} />} {children}
    </button>
  );
}
export function Badge({ children, color = '' }: { children: ReactNode; color?: string }) {
  return <span className={`badge ${color}`}>{children}</span>;
}
export function DueDate({ value }: { value?: string }) {
  const d = due(value);
  return (
    <>
      <Badge color={d.color}>{d.label}</Badge>
      {value && <span className="cell-sub">до {dateFormat(value)}</span>}
    </>
  );
}
export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
export function Panel({
  title,
  description,
  action,
  children,
  className = '',
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-header">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Empty({
  title,
  description,
  icon = 'equipment',
  children,
}: {
  title: string;
  description: string;
  icon?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Stat({
  label,
  value,
  foot,
  icon,
}: {
  label: string;
  value: number;
  foot: string;
  icon: string;
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        <div className="stat-icon">
          <Icon name={icon} />
        </div>
      </div>
      <div className="stat-number">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}
export function Progress({ done, total }: { done: number; total: number }) {
  return (
    <progress
      className="progress"
      max={total || 1}
      value={done}
      aria-label={`Выполнено ${done} из ${total}`}
    />
  );
}
export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label>
      <span>
        {label}
        {props.required ? ' *' : ''}
      </span>
      <input {...props} />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}
export function SelectField({
  label,
  options,
  placeholder,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: Record<string, string>;
  placeholder?: string;
}) {
  return (
    <label>
      <span>
        {label}
        {props.required ? ' *' : ''}
      </span>
      <select {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Search({
  value,
  onChange,
  placeholder = 'Поиск по реестру',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="search-wrap">
      <span className="sr-only">Поиск</span>
      <Icon name="search" />
      <input
        type="search"
        className="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Tabs({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
}) {
  return (
    <div className="tabs" role="group" aria-label="Фильтр списка">
      {Object.entries(options).map(([key, label]) => (
        <button
          type="button"
          key={key}
          className={`tab ${value === key ? 'active' : ''}`}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
