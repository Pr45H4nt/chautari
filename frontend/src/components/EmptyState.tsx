import { ChautariTree } from './ChautariTree';

interface Props {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      {/* An empty chautari: the platform is there, nobody has sat down yet. */}
      <ChautariTree variant="full" className="mb-3 h-16 w-16 text-amber/25" />
      <div className="font-serif text-xl text-chalk-bright">{title}</div>
      {description && (
        <div className="max-w-md text-sm leading-relaxed text-chalk-quiet">{description}</div>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
