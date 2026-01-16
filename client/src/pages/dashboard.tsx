import { useRoute } from "wouter";
import { useGame, useNextTurn } from "@/hooks/use-game";
import { Layout } from "@/components/layout";
import { StatCard } from "@/components/stat-card";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Users, TrendingUp, Vote, AlertCircle, Calendar } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";

export default function Dashboard() {
  const [, params] = useRoute("/game/:id");
  const gameId = Number(params?.id);
  
  const { data, isLoading } = useGame(gameId);
  const nextTurn = useNextTurn();

  if (isLoading || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="space-y-4 w-full max-w-md p-8">
          <Skeleton className="h-12 w-3/4 rounded-lg" />
          <Skeleton className="h-64 w-full rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        </div>
      </div>
    );
  }

  const { game, parties, polls, events } = data;
  const playerParty = parties.find(p => p.isPlayer);
  const rulingParty = parties.reduce((prev, current) => (prev.currentSeats > current.currentSeats) ? prev : current);
  
  // Prepare chart data (last 10 turns)
  const chartData = polls.slice(-10).map(poll => {
    const results = poll.results as Record<string, number>;
    return {
      turn: poll.turn,
      ...Object.entries(results).reduce((acc, [partyId, score]) => {
        const party = parties.find(p => p.id === Number(partyId));
        if (party) acc[party.name] = score;
        return acc;
      }, {} as Record<string, number>)
    };
  });

  return (
    <Layout 
      gameId={gameId} 
      turn={game.currentTurn} 
      onNextTurn={() => nextTurn.mutate(gameId)}
      isProcessingTurn={nextTurn.isPending}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Public Support" 
          value={`${playerParty?.baseSupport}%`} 
          trend="neutral"
          icon={Users}
        />
        <StatCard 
          title="Parliament Seats" 
          value={playerParty?.currentSeats || 0} 
          description={playerParty?.currentSeats === rulingParty.currentSeats ? "Ruling Party" : "In Opposition"}
          icon={Vote}
        />
        <StatCard 
          title="Economic Ideology" 
          value={playerParty?.ideologyEconomic || 0}
          description="Scale: -100 (Left) to 100 (Right)"
          icon={TrendingUp}
        />
        <StatCard 
          title="Social Ideology" 
          value={playerParty?.ideologySocial || 0}
          description="Scale: -100 (Prog) to 100 (Cons)"
          icon={TrendingUp}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Chart */}
        <div className="lg:col-span-2">
          <Card className="h-full border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="font-serif text-xl">Polling Trends</CardTitle>
            </CardHeader>
            <CardContent className="h-[350px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="turn" stroke="#94a3b8" tick={{fontSize: 12}} tickLine={false} axisLine={false} />
                  <YAxis stroke="#94a3b8" tick={{fontSize: 12}} tickLine={false} axisLine={false} domain={[0, 100]} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                  {parties.map((party) => (
                    <Line
                      key={party.id}
                      type="monotone"
                      dataKey={party.name}
                      stroke={party.color}
                      strokeWidth={3}
                      dot={false}
                      activeDot={{ r: 6 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Events Feed */}
        <div className="lg:col-span-1">
          <Card className="h-full border-slate-200 shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="font-serif text-xl flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-primary" />
                Latest Events
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-slate-100 max-h-[350px] overflow-y-auto">
                {events.slice().reverse().map((event) => (
                  <div key={event.id} className="p-4 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-wider">
                        {event.type}
                      </Badge>
                      <span className="text-xs text-slate-400 font-medium">Turn {event.turn}</span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed font-medium">
                      {event.message}
                    </p>
                  </div>
                ))}
                {events.length === 0 && (
                  <div className="p-8 text-center text-slate-400">
                    <Calendar className="w-8 h-8 mx-auto mb-2 opacity-20" />
                    <p>No events recorded yet.</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
