import { useRoute } from "wouter";
import { useGame, useNextTurn } from "@/hooks/use-game";
import { Layout } from "@/components/layout";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Wallet, TrendingDown, TrendingUp, PiggyBank } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Budget() {
  const [, params] = useRoute("/game/:id/budget");
  const gameId = Number(params?.id);
  
  const { data, isLoading } = useGame(gameId);
  const nextTurn = useNextTurn();

  if (isLoading || !data) {
    return <div className="p-8"><Skeleton className="h-96 w-full" /></div>;
  }

  const { game, policies } = data;
  const taxRate = policies.find(p => p.name === "Tax Rate")?.currentValue ?? 0;
  
  // Calculate specific costs (same as server-side for consistency)
  const taxRevenueFactor = (100 - taxRate) / 100;
  const revenue = (taxRevenueFactor * game.gdp * 2);
  
  const healthcare = policies.find(p => p.name === "Public Healthcare")?.currentValue ?? 0;
  const education = policies.find(p => p.name === "Education Subsidies")?.currentValue ?? 0;
  const welfare = policies.find(p => p.name === "Welfare")?.currentValue ?? 0;
  const military = policies.find(p => p.name === "Military Strength")?.currentValue ?? 0;
  const lawEnforcement = policies.find(p => p.name === "Law Enforcement")?.currentValue ?? 0;

  const expenses = [
    { label: "Public Healthcare", value: Math.round((100 - healthcare) * 0.4), color: "text-red-500" },
    { label: "Education", value: Math.round((100 - education) * 0.3), color: "text-purple-500" },
    { label: "Welfare", value: Math.round((100 - welfare) * 0.5), color: "text-blue-500" },
    { label: "Military", value: Math.round(military * 0.6), color: "text-slate-500" },
    { label: "Law Enforcement", value: Math.round(lawEnforcement * 0.2), color: "text-orange-500" },
  ];

  const totalExpenditure = expenses.reduce((acc, curr) => acc + curr.value, 0);
  const surplus = Math.round(revenue - totalExpenditure);

  return (
    <Layout 
      gameId={gameId} 
      turn={game.currentTurn} 
      onNextTurn={() => nextTurn.mutate(gameId)}
      isProcessingTurn={nextTurn.isPending}
    >
      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-serif font-bold text-slate-900 mb-2">National Budget</h2>
          <p className="text-slate-500">Managing the country's finances and fiscal health.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-6 bg-white border-slate-100 shadow-sm rounded-xl">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Revenue</p>
                <h3 className="text-3xl font-serif font-bold text-green-600 mt-1">${Math.round(revenue)}B</h3>
              </div>
              <div className="p-3 rounded-lg bg-green-50 text-green-600">
                <PiggyBank className="w-6 h-6" />
              </div>
            </div>
          </Card>

          <Card className="p-6 bg-white border-slate-100 shadow-sm rounded-xl">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Expenditure</p>
                <h3 className="text-3xl font-serif font-bold text-red-600 mt-1">${totalExpenditure}B</h3>
              </div>
              <div className="p-3 rounded-lg bg-red-50 text-red-600">
                <TrendingDown className="w-6 h-6" />
              </div>
            </div>
          </Card>

          <Card className={cn(
            "p-6 border-slate-100 shadow-sm rounded-xl",
            surplus >= 0 ? "bg-green-50/50" : "bg-red-50/50"
          )}>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Fiscal Status</p>
                <h3 className={cn(
                  "text-3xl font-serif font-bold mt-1",
                  surplus >= 0 ? "text-green-700" : "text-red-700"
                )}>
                  {surplus >= 0 ? "Surplus" : "Deficit"}
                </h3>
                <p className="text-sm font-medium mt-1">
                  {surplus >= 0 ? "+" : ""}{surplus}B per turn
                </p>
              </div>
              <div className={cn(
                "p-3 rounded-lg",
                surplus >= 0 ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
              )}>
                {surplus >= 0 ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
              </div>
            </div>
          </Card>
        </div>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="font-serif">Expenditure Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {expenses.map((expense) => (
                <div key={expense.label} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-slate-700">{expense.label}</span>
                    <span className="font-bold text-slate-900">${expense.value}B</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className={cn("h-full bg-current", expense.color)}
                      style={{ width: `${Math.min(100, (expense.value / totalExpenditure) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
