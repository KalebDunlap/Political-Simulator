import { useRoute } from "wouter";
import { useGame, useNextTurn } from "@/hooks/use-game";
import { Layout } from "@/components/layout";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

export default function Polls() {
  const [, params] = useRoute("/game/:id/polls");
  const gameId = Number(params?.id);
  
  const { data, isLoading } = useGame(gameId);
  const nextTurn = useNextTurn();

  if (isLoading || !data) {
    return <div className="p-8"><Skeleton className="h-96 w-full" /></div>;
  }

  const { game, parties, polls } = data;

  // Prepare full history chart data - use party IDs to avoid duplicate name issues
  const chartData = [...polls].sort((a, b) => a.turn - b.turn).map(poll => {
    const results = poll.results as Record<string, number>;
    return {
      turn: poll.turn,
      ...Object.entries(results).reduce((acc, [partyId, score]) => {
        acc[`party_${partyId}`] = score;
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
      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-serif font-bold text-slate-900 mb-2">Public Opinion Polls</h2>
          <p className="text-slate-500">Historical tracking of party support across all turns.</p>
        </div>

        <Card className="h-[600px] border-slate-200 shadow-md">
          <CardHeader>
            <CardTitle className="font-serif">Historical Support Trends</CardTitle>
          </CardHeader>
          <CardContent className="h-[500px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis 
                  dataKey="turn" 
                  stroke="#94a3b8" 
                  tick={{fontSize: 12}} 
                  tickLine={false} 
                  axisLine={false}
                  label={{ value: 'Turn Number', position: 'insideBottom', offset: -10, fill: '#94a3b8' }} 
                />
                <YAxis 
                  stroke="#94a3b8" 
                  tick={{fontSize: 12}} 
                  tickLine={false} 
                  axisLine={false} 
                  domain={[0, 100]}
                  label={{ value: '% Support', angle: -90, position: 'insideLeft', fill: '#94a3b8' }}
                />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Legend verticalAlign="top" height={36} />
                {parties.map((party) => (
                  <Line
                    key={party.id}
                    type="monotone"
                    dataKey={`party_${party.id}`}
                    name={party.name}
                    stroke={party.color}
                    strokeWidth={3}
                    dot={{ r: 3 }}
                    activeDot={{ r: 6 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
