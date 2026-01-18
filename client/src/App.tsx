import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import StartGame from "@/pages/start-game";
import Dashboard from "@/pages/dashboard";
import Policies from "@/pages/policies";
import Parliament from "@/pages/parliament";
import Polls from "@/pages/polls";
import Budget from "@/pages/budget";

function Router() {
  return (
    <Switch>
      <Route path="/" component={StartGame} />
      <Route path="/game/:id" component={Dashboard} />
      <Route path="/game/:id/policies" component={Policies} />
      <Route path="/game/:id/parliament" component={Parliament} />
      <Route path="/game/:id/polls" component={Polls} />
      <Route path="/game/:id/budget" component={Budget} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
