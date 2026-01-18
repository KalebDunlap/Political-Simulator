import { Link, useLocation } from "wouter";
import { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { 
  LayoutDashboard, 
  Scale, 
  Landmark, 
  BarChart3, 
  ChevronRight,
  LogOut,
  Wallet
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface LayoutProps {
  children: ReactNode;
  gameId: number;
  turn: number;
  onNextTurn: () => void;
  isProcessingTurn: boolean;
}

export function Layout({ children, gameId, turn, onNextTurn, isProcessingTurn }: LayoutProps) {
  const [location] = useLocation();

  const navItems = [
    { href: `/game/${gameId}`, label: "Dashboard", icon: LayoutDashboard },
    { href: `/game/${gameId}/policies`, label: "Policies", icon: Scale },
    { href: `/game/${gameId}/parliament`, label: "Parliament", icon: Landmark },
    { href: `/game/${gameId}/polls`, label: "Polls", icon: BarChart3 },
    { href: `/game/${gameId}/budget`, label: "Budget", icon: Wallet },
  ];

  const [, setLocation] = useLocation();
  const { mutate: deleteGame } = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/games/${gameId}`);
    },
    onSuccess: () => {
      setLocation("/");
    }
  });

  const locationValue = location;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-slate-900 text-white flex-shrink-0 md:h-screen sticky top-0 z-50">
        <div className="p-6 border-b border-slate-800">
          <h1 className="text-2xl font-serif font-bold text-slate-100 tracking-wide">
            Statecraft
          </h1>
          <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest font-semibold">
            Political Simulator
          </p>
        </div>

        <nav className="p-4 space-y-2 flex-1">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <div 
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-all duration-200 group",
                    isActive 
                      ? "bg-primary text-white shadow-lg shadow-primary/20" 
                      : "text-slate-400 hover:text-white hover:bg-slate-800"
                  )}
                >
                  <item.icon className={cn("w-5 h-5", isActive ? "text-secondary" : "group-hover:text-slate-200")} />
                  <span className="font-medium">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div 
            onClick={() => deleteGame()}
            className="flex items-center gap-3 px-4 py-3 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium">Exit Game</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between sticky top-0 z-40 shadow-sm/50">
          <div className="flex items-center gap-6">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Current Date</span>
              <span className="text-lg font-serif font-semibold text-slate-900">
                Year {2024 + Math.floor(turn / 4)} 
                <span className="text-slate-400 mx-2">•</span> 
                Q{(turn % 4) + 1}
              </span>
            </div>
            <div className="h-8 w-px bg-slate-200 mx-2" />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Administration</span>
              <span className="text-sm font-medium text-slate-700">Turn {turn}</span>
            </div>
          </div>

          <Button 
            onClick={onNextTurn} 
            disabled={isProcessingTurn}
            className="bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20 px-6"
          >
            {isProcessingTurn ? (
              "Processing..."
            ) : (
              <>
                Next Turn <ChevronRight className="w-4 h-4 ml-2" />
              </>
            )}
          </Button>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-4 md:p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
