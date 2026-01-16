import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon?: LucideIcon;
  trend?: "up" | "down" | "neutral";
  className?: string;
}

export function StatCard({ title, value, description, icon: Icon, trend, className }: StatCardProps) {
  return (
    <div className={cn(
      "bg-white rounded-xl border border-slate-100 shadow-sm p-6 hover:shadow-md transition-all duration-300",
      className
    )}>
      <div className="flex justify-between items-start mb-4">
        <div>
          <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider">{title}</p>
          <h3 className="text-3xl font-serif font-bold text-slate-900 mt-1">{value}</h3>
        </div>
        {Icon && (
          <div className="p-3 rounded-lg bg-slate-50 text-primary">
            <Icon className="w-6 h-6" />
          </div>
        )}
      </div>
      
      {(description || trend) && (
        <div className="flex items-center gap-2 text-sm">
          {trend === "up" && <span className="text-green-600 font-medium">↑ Increasing</span>}
          {trend === "down" && <span className="text-red-600 font-medium">↓ Decreasing</span>}
          <span className="text-slate-400">{description}</span>
        </div>
      )}
    </div>
  );
}
