import { useRoute } from "wouter";
import { useGame, useNextTurn, useUpdatePolicy } from "@/hooks/use-game";
import { Layout } from "@/components/layout";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Info, AlertTriangle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Policies() {
  const [, params] = useRoute("/game/:id/policies");
  const gameId = Number(params?.id);
  
  const { data, isLoading } = useGame(gameId);
  const nextTurn = useNextTurn();
  const updatePolicy = useUpdatePolicy();

  if (isLoading || !data) {
    return <div className="p-8"><Skeleton className="h-96 w-full" /></div>;
  }

  const { game, policies } = data;

  const economicPolicies = policies.filter(p => p.type === 'economic');
  const socialPolicies = policies.filter(p => p.type === 'social');
  const defensePolicies = policies.filter(p => p.type === 'defense');

  const handlePolicyChange = (policyId: number, value: number[]) => {
    updatePolicy.mutate({
      gameId,
      policyId,
      updates: { proposedValue: value[0] }
    });
  };

  const PolicyCard = ({ policy }: { policy: typeof policies[0] }) => {
    const isProposed = policy.proposedValue !== null && policy.proposedValue !== policy.currentValue;
    const displayValue = isProposed ? policy.proposedValue! : policy.currentValue;

    const labels: Record<string, { left: string, right: string }> = {
      "Tax Rate": { left: "Maximum Extraction", right: "Abolished" },
      "Public Healthcare": { left: "Universal Public", right: "Fully Private" },
      "Environmental Regs": { left: "Zero Impact", right: "Unregulated" },
      "Civil Liberties": { left: "Absolute Freedom", right: "Totalitarian" },
      "Immigration Control": { left: "Open Borders", right: "Closed Borders" },
      "Welfare": { left: "Universal Basic Income", right: "No Social Safety Net" },
      "Law Enforcement": { left: "Abolished/Reformed", right: "Police State" },
      "Gay Rights": { left: "Full Equality", right: "Criminalized" },
      "Education Subsidies": { left: "Free Education", right: "Fully Private" },
      "Military Strength": { left: "Pacifist/Disarmed", right: "Global Superpower" },
    };

    const label = labels[policy.name] || { left: "Minimum", right: "Maximum" };

    return (
      <Card className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
        <CardContent className="pt-6">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-lg">{policy.name}</h3>
              <p className="text-sm text-slate-500 mt-1">{policy.description}</p>
            </div>
            {isProposed && (
              <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-200 border-amber-200">
                Pending Change
              </Badge>
            )}
          </div>

          <div className="space-y-6">
            <div className="flex justify-between text-xs font-bold text-slate-400 uppercase tracking-widest">
              <span>{label.left}</span>
              <span>{label.right}</span>
            </div>
            
            <Slider
              defaultValue={[displayValue]}
              max={100}
              step={1}
              className="py-2"
              onValueCommit={(val) => handlePolicyChange(policy.id, val)}
            />

            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-500">
                Current: <span className="font-mono font-bold text-slate-700">{policy.currentValue}</span>
              </span>
              {isProposed && (
                <span className="text-amber-600 font-medium animate-pulse">
                  Proposed: <span className="font-mono">{policy.proposedValue}</span>
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <Layout 
      gameId={gameId} 
      turn={game.currentTurn} 
      onNextTurn={() => nextTurn.mutate(gameId)}
      isProcessingTurn={nextTurn.isPending}
    >
      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-serif font-bold text-slate-900 mb-2">Legislative Agenda</h2>
          <p className="text-slate-500">Propose changes to national policies. Changes will be voted on in the next parliamentary session.</p>
        </div>

        <Alert className="bg-blue-50 border-blue-200 text-blue-900">
          <Info className="h-4 w-4 text-blue-600" />
          <AlertTitle className="font-bold text-blue-800">Strategy Tip</AlertTitle>
          <AlertDescription className="text-blue-700">
            Moving sliders too far from the "Public Preference" can reduce your support, but sticking too close to the center might alienate your base.
          </AlertDescription>
        </Alert>

        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <h3 className="text-xl font-bold text-slate-800">Economic Policy</h3>
            <Separator className="flex-1" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {economicPolicies.map(policy => (
              <PolicyCard key={policy.id} policy={policy} />
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <h3 className="text-xl font-bold text-slate-800">Social Policy</h3>
            <Separator className="flex-1" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {socialPolicies.map(policy => (
              <PolicyCard key={policy.id} policy={policy} />
            ))}
          </div>
        </div>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <h3 className="text-xl font-bold text-slate-800">Defense & Security Policy</h3>
            <Separator className="flex-1" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {defensePolicies.map(policy => (
              <PolicyCard key={policy.id} policy={policy} />
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
}
