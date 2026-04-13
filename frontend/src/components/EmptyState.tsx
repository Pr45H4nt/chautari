interface Props {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="card flex flex-col items-center gap-2 py-10 text-center">
      <div className="text-base font-medium text-slate-800">{title}</div>
      {description && <div className="max-w-md text-sm text-slate-500">{description}</div>}
      {action}
    </div>
  );
}
