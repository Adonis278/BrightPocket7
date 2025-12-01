import { Card } from "./card";

interface ChartCardProps {
  title: string;
  headline: string;
  change?: string;
  children?: React.ReactNode;
}

export function ChartCard({ title, headline, change, children }: ChartCardProps) {
  return (
    <Card className="space-y-4">
      <div>
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-3xl font-semibold text-slate-900">{headline}</span>
          {change ? <span className="text-sm text-emerald-600">{change}</span> : null}
        </div>
      </div>
      {children}
    </Card>
  );
}
