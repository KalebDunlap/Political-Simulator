import { useRoute } from "wouter";
import { useGame, useNextTurn } from "@/hooks/use-game";
import { Layout } from "@/components/layout";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export default function Parliament() {
  const [, params] = useRoute("/game/:id/parliament");
  const gameId = Number(params?.id);
  
  const { data, isLoading } = useGame(gameId);
  const nextTurn = useNextTurn();

  if (isLoading || !data) {
    return <div className="p-8"><Skeleton className="h-96 w-full" /></div>;
  }

  const { game, parties } = data;
  const totalSeats = parties.reduce((sum, p) => sum + p.currentSeats, 0);
  const majorityThreshold = Math.floor(totalSeats / 2) + 1;

  // Sort parties by seats for the list
  const sortedParties = [...parties].sort((a, b) => b.currentSeats - a.currentSeats);

  return (
    <Layout 
      gameId={gameId} 
      turn={game.currentTurn} 
      onNextTurn={() => nextTurn.mutate(gameId)}
      isProcessingTurn={nextTurn.isPending}
    >
      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-serif font-bold text-slate-900 mb-2">Parliamentary Chamber</h2>
          <p className="text-slate-500">
            Total Seats: <span className="font-mono font-bold text-slate-900">{totalSeats}</span> • 
            Majority Threshold: <span className="font-mono font-bold text-slate-900">{majorityThreshold}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <Card className="lg:col-span-2 border-slate-200 shadow-md">
            <CardHeader>
              <CardTitle className="font-serif">Seat Distribution</CardTitle>
            </CardHeader>
            <CardContent className="h-[400px] flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={parties}
                    cx="50%"
                    cy="80%"
                    startAngle={180}
                    endAngle={0}
                    innerRadius={100}
                    outerRadius={200}
                    paddingAngle={2}
                    dataKey="currentSeats"
                  >
                    {parties.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number, name: string) => [
                      `${value} seats (${((value / totalSeats) * 100).toFixed(1)}%)`, 
                      parties.find(p => p.currentSeats === value)?.name
                    ]}
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4">Party Breakdown</h3>
            {sortedParties.map((party) => (
              <Card key={party.id} className="border-l-4 border-slate-100 shadow-sm" style={{ borderLeftColor: party.color }}>
                <CardContent className="p-4 flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-slate-900">{party.name}</h4>
                    <p className="text-xs text-slate-500">
                      {party.isPlayer ? "(You)" : "Opposition"}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="block text-2xl font-serif font-bold text-slate-800">
                      {party.currentSeats}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      {party.currentSeats >= 251 ? "RULING" : "OPPOSITION"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
}
