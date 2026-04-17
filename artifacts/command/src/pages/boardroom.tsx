import { useListAgents, useGetOrgSummary, useListActivityFeed, useTriggerOrgHeartbeat } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Activity, BrainCircuit, Users, DollarSign, Zap, Clock, ShieldAlert, LayoutDashboard } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "wouter";
import { format } from "date-fns";

export default function Boardroom() {
  const { data: orgSummary } = useGetOrgSummary({
    query: { refetchInterval: 5000 }
  });
  
  const { data: agents } = useListAgents({
    query: { refetchInterval: 5000 }
  });

  const { data: feed } = useListActivityFeed({ limit: 10 }, {
    query: { refetchInterval: 5000 }
  });

  const triggerHeartbeat = useTriggerOrgHeartbeat();

  return (
    <div className="p-6 md:p-10 space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <LayoutDashboard className="w-8 h-8 text-primary" />
            Boardroom
          </h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">NEXGEN AI • ORG COMMAND CENTER</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end mr-4">
            <span className="text-xs font-mono text-muted-foreground">SYSTEM STATUS</span>
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-500">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              ONLINE
            </div>
          </div>
          <Button 
            onClick={() => triggerHeartbeat.mutate()} 
            disabled={triggerHeartbeat.isPending}
            className="font-mono"
            variant="outline"
          >
            <Zap className="w-4 h-4 mr-2" />
            TRIGGER ORG TICK
          </Button>
        </div>
      </div>

      {orgSummary && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-card/50 backdrop-blur border-border/50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-mono font-medium text-muted-foreground">ACTIVE AGENTS</CardTitle>
              <Users className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{orgSummary.agentCount}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {orgSummary.autonomyEnabledCount} autonomous
              </p>
            </CardContent>
          </Card>
          <Card className="bg-card/50 backdrop-blur border-border/50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-mono font-medium text-muted-foreground">DAILY TOKENS</CardTitle>
              <BrainCircuit className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{(orgSummary.dailyTokensUsed / 1000).toFixed(1)}k</div>
              <Progress 
                value={(orgSummary.dailyTokensUsed / orgSummary.dailyTokenBudget) * 100} 
                className="h-1.5 mt-3"
              />
            </CardContent>
          </Card>
          <Card className="bg-card/50 backdrop-blur border-border/50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-mono font-medium text-muted-foreground">DAILY COST</CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${orgSummary.estimatedDailyCostUsd.toFixed(2)}</div>
              <p className="text-xs text-muted-foreground mt-1">
                Est. monthly: ${orgSummary.estimatedMonthlyCostUsd.toFixed(2)}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-card/50 backdrop-blur border-border/50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-mono font-medium text-muted-foreground">EVENTS TODAY</CardTitle>
              <Activity className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{orgSummary.eventsToday}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {orgSummary.delegationsToday} delegations
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        <div className="xl:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              Executive Team
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agents?.map((agent, i) => (
              <motion.div
                key={agent.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <Link href={`/agents/${agent.id}`}>
                  <Card className="hover:bg-accent/5 transition-colors cursor-pointer group h-full border-border/50 bg-card/40 backdrop-blur">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-lg font-bold group-hover:text-primary transition-colors">{agent.name}</CardTitle>
                          <div className="text-sm font-mono text-muted-foreground mt-1">{agent.role}</div>
                        </div>
                        <Badge variant={agent.status === "idle" ? "secondary" : "default"} className="font-mono text-[10px]">
                          {agent.status === "thinking" || agent.status === "delegating" ? (
                            <span className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                              {agent.status.toUpperCase()}
                            </span>
                          ) : (
                            agent.status.toUpperCase()
                          )}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="text-sm text-foreground/80 line-clamp-2 min-h-[2.5rem]">
                          {agent.currentFocus || "Waiting for tasks..."}
                        </div>
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="text-muted-foreground">{agent.selectedModel}</span>
                          <span className={agent.autonomyEnabled ? "text-emerald-500" : "text-muted-foreground"}>
                            {agent.autonomyEnabled ? "AUTO ON" : "MANUAL"}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              Live Feed
            </h2>
            <Link href="/feed">
              <Button variant="link" size="sm" className="text-xs">View All</Button>
            </Link>
          </div>
          <Card className="border-border/50 bg-card/40 backdrop-blur h-[600px] flex flex-col">
            <CardContent className="p-0 flex-1 overflow-y-auto">
              <div className="divide-y divide-border/30">
                {feed?.map((event, i) => (
                  <motion.div 
                    key={event.id}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="p-4 text-sm hover:bg-accent/5 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px] uppercase">
                          {event.eventType.replace('_', ' ')}
                        </Badge>
                        <span className="font-medium">{agents?.find(a => a.id === event.agentId)?.name || `Agent ${event.agentId}`}</span>
                      </div>
                      <span className="text-xs text-muted-foreground flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {format(new Date(event.createdAt), 'HH:mm:ss')}
                      </span>
                    </div>
                    <div className="font-medium text-foreground mb-1">{event.title}</div>
                    <div className="text-muted-foreground text-xs line-clamp-2">{event.description}</div>
                  </motion.div>
                ))}
                {!feed?.length && (
                  <div className="p-8 text-center text-muted-foreground text-sm font-mono flex flex-col items-center gap-2">
                    <Activity className="w-8 h-8 opacity-20" />
                    NO RECENT ACTIVITY
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

