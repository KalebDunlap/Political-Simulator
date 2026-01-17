import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useCreateGame } from "@/hooks/use-game";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2, TrendingUp, Shield, Scale, Dices } from "lucide-react";

const PARTY_NAMES = [
  "Progressive Alliance", "National Union", "Democratic Bloc", 
  "People's Front", "Reform Party", "Liberty Party", 
  "Solidarity Bloc", "Citizens Action"
];

export default function StartGame() {
  const [, setLocation] = useLocation();
  const createGame = useCreateGame();
  
  const [formData, setFormData] = useState({
    partyName: "",
    ideology: "centrist" as "progressive" | "conservative" | "centrist",
  });

  const generateRandomName = () => {
    const name = PARTY_NAMES[Math.floor(Math.random() * PARTY_NAMES.length)];
    setFormData(prev => ({ ...prev, partyName: name }));
  };

  useEffect(() => {
    generateRandomName();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createGame.mutate(formData, {
      onSuccess: (data) => {
        setLocation(`/game/${data.id}`);
      },
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="absolute inset-0 z-0 overflow-hidden opacity-5 pointer-events-none">
        <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-primary rounded-full blur-[100px] -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-secondary rounded-full blur-[100px] translate-x-1/2 translate-y-1/2" />
      </div>

      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 z-10">
        <div className="flex flex-col justify-center space-y-6">
          <div>
            <h1 className="text-5xl md:text-6xl font-serif font-bold text-slate-900 mb-4">
              Lead the <span className="text-primary">Nation</span>.
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed max-w-md">
              Step into the arena of national politics. Form your party, draft legislation, and navigate the treacherous waters of public opinion to secure your legacy.
            </p>
          </div>
          
          <div className="grid grid-cols-1 gap-4">
            <div className="flex items-center gap-4 p-4 bg-white rounded-xl shadow-sm border border-slate-100">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Economic Strategy</h3>
                <p className="text-sm text-slate-500">Manage inflation, taxes, and growth.</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-white rounded-xl shadow-sm border border-slate-100">
              <div className="p-3 bg-red-50 text-red-600 rounded-lg">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Social Stability</h3>
                <p className="text-sm text-slate-500">Address civil rights and public order.</p>
              </div>
            </div>
          </div>
        </div>

        <Card className="border-0 shadow-2xl shadow-slate-200 bg-white/80 backdrop-blur-xl">
          <CardHeader className="space-y-2 pb-6 border-b border-slate-100">
            <CardTitle className="text-2xl font-serif">Establish Your Party</CardTitle>
            <CardDescription>Begin your political career by registering your party.</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <form onSubmit={handleSubmit} className="space-y-8">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="partyName" className="text-xs font-bold uppercase tracking-wider text-slate-500">Party Name</Label>
                  <div className="flex gap-2">
                    <Input 
                      id="partyName" 
                      placeholder="e.g. Conservative Party" 
                      value={formData.partyName}
                      onChange={(e) => setFormData(prev => ({ ...prev, partyName: e.target.value }))}
                      required
                      className="h-12 bg-white border-slate-200 focus:border-primary focus:ring-primary/10 text-lg"
                    />
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="icon" 
                      onClick={generateRandomName}
                      className="h-12 w-12 border-slate-200"
                    >
                      <Dices className="h-5 w-5 text-slate-500" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Political Ideology</Label>
                  <RadioGroup 
                    value={formData.ideology} 
                    onValueChange={(val) => setFormData(prev => ({ ...prev, ideology: val as any }))}
                    className="grid grid-cols-1 md:grid-cols-3 gap-4"
                  >
                    {[
                      { value: "progressive", label: "Progressive", desc: "Equality & Reform", icon: TrendingUp },
                      { value: "centrist", label: "Centrist", desc: "Balance & Pragmatism", icon: Scale },
                      { value: "conservative", label: "Conservative", desc: "Order & Tradition", icon: Shield },
                    ].map((option) => (
                      <Label
                        key={option.value}
                        className={`
                          flex flex-col items-center justify-center p-4 rounded-xl border-2 cursor-pointer transition-all hover:bg-slate-50
                          ${formData.ideology === option.value 
                            ? "border-primary bg-primary/5 ring-2 ring-primary/20" 
                            : "border-slate-100 bg-white"}
                        `}
                      >
                        <RadioGroupItem value={option.value} className="sr-only" />
                        <option.icon className={`w-8 h-8 mb-3 ${formData.ideology === option.value ? "text-primary" : "text-slate-400"}`} />
                        <span className="font-bold text-slate-900">{option.label}</span>
                        <span className="text-xs text-slate-500 mt-1">{option.desc}</span>
                      </Label>
                    ))}
                  </RadioGroup>
                </div>
              </div>

              <Button 
                type="submit" 
                className="w-full h-14 text-lg font-semibold bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/25 rounded-xl transition-all hover:-translate-y-0.5"
                disabled={createGame.isPending}
              >
                {createGame.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Creating Game...
                  </>
                ) : (
                  "Launch Campaign"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
