import {
  useListAgents,
  useGetOrgSummary,
  useListActivityFeed,
  useTriggerOrgHeartbeat,
  getListAgentsQueryKey,
  getGetOrgSummaryQueryKey,
  getListActivityFeedQueryKey,
} from "@workspace/api-client-react";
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
    query: { queryKey: getGetOrgSummaryQueryKey(), refetchInterval: 5000 },
  });

  const { data: agents } = useListAgents({
    query: { queryKey: getListAgentsQueryKey(), refetchInterval: 5000 },
  });

  const { data: feedPage } = useListActivityFeed(
    { limit: 10 },
    { query: { queryKey: getListActivityFeedQueryKey({ limit: 10 }), refetchInterval: 5000 } },
  );
  const feed = feedPage?.items;

  const triggerHeartbeat = useTriggerOrgHeartbeat();

  return (
    <div className="p-4 sm:p-6 md:p-10 space-y-6 md:space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <LayoutDashboard className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            <span>NexGen AI Boardroom</span>
          </h1>
          <p className="text-sm text-muted-foreground font-mono mt-1">
            Real-time view of your AI executive team
          </p>
        </div>
        <Button
          onClick={() => triggerHeartbeat.mutate()}
          disabled={triggerHeartbeat.isPending}
          variant="outline"
          className="font-mono"
          data-testid="button-trigger-heartbeat"
        >
          <Zap className="w-4 h-4 mr-2" />
          {triggerHeartbeat.isPending ? "TICKING..." : "TICK ORG"}
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <Card className="bg-card/40 backdrop-blur border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-mono">
              <Users className="w-3 h-3" /> AGENTS
            </div>
            <div className="text-2xl font-bold mt-1">{orgSummary?.agentCount ?? "—"}</div>
            <div className="text-xs text-muted-foreground font-mono">
              {orgSummary?.autonomyEnabledCount ?? 0} autonomous
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/40 backdrop-blur border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-mono">
              <Activity className="w-3 h-3" /> ACTIVE NOW
            </div>
            <div className="text-2xl font-bold mt-1 text-emerald-400">
              {agents?.filter((a) => a.status !== "idle").length ?? "—"}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/40 backdrop-blur border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-mono">
              <BrainCircuit className="w-3 h-3" /> TOKENS TODAY
            </div>
            <div className="text-2xl font-bold mt-1">
              {orgSummary?.dailyTokensUsed
                ? `${(orgSummary.dailyTokensUsed / 1000).toFixed(1)}k`
                : "0"}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/40 backdrop-blur border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-mono">
              <DollarSign className="w-3 h-3" /> COST TODAY
            </div>
            <div className="text-2xl font-bold mt-1">
              ${orgSummary?.estimatedDailyCostUsd?.toFixed(2) ?? "0.00"}
            </div>
          </CardContent>
        </Card>
      </div>

      <div>
        <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-mono mb-4">
          Executive Team
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {agents?.map((agent, i) => {
            return (
              <motion.div
                key={agent.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Link href={`/agents/${agent.id}`}>
                  <Card
                    className="bg-card/40 backdrop-blur border-border/50 hover:border-primary/50 transition-colors cursor-pointer"
                    data-testid={`card-agent-${agent.id}`}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-md flex items-center justify-center text-sm font-bold shrink-0 border border-border/50"
                            style={{ backgroundColor: `${agent.accentColor}20`, color: agent.accentColor }}
                          >
                            {agent.name.split(" ").map((n) => n[0]).join("")}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">{agent.name}</div>
                            <div className="text-xs text-muted-foreground font-mono truncate">
                              {agent.role}
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant={agent.status === "idle" ? "secondary" : "default"}
                          className="font-mono text-[10px] uppercase shrink-0"
                        >
                          {agent.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0 space-y-3">
                      <div className="text-xs text-muted-foreground line-clamp-2">{agent.title}</div>
                      <div className="flex justify-between text-[10px] font-mono">
                        <span className="text-muted-foreground">MODEL</span>
                        <span>{agent.selectedModel}</span>
                      </div>
                      {agent.currentFocus && (
                        <div className="text-[11px] text-muted-foreground line-clamp-1 italic">
                          → {agent.currentFocus}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>

      <Card className="bg-card/40 backdrop-blur border-border/50">
        <CardHeader>
          <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
            <Activity className="w-4 h-4" /> RECENT ACTIVITY
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border/30">
            {feed?.map((event) => {
              const agent = agents?.find((a) => a.id === event.agentId);
              return (
                <div key={event.id} className="p-3 hover:bg-accent/5 transition-colors">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: agent?.accentColor ?? undefined }}
                      >
                        {agent?.name ?? `Agent ${event.agentId}`}
                      </span>
                      <Badge variant="outline" className="font-mono text-[9px] uppercase">
                        {event.eventType.replace("_", " ")}
                      </Badge>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {format(new Date(event.createdAt), "HH:mm:ss")}
                    </span>
                  </div>
                  <div className="text-sm">{event.title}</div>
                  <div className="text-xs text-muted-foreground line-clamp-1">{event.description}</div>
                </div>
              );
            })}
            {!feed?.length && (
              <div className="p-6 text-center text-muted-foreground font-mono text-xs flex items-center justify-center gap-2">
                <ShieldAlert className="w-4 h-4" /> NO ACTIVITY YET
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
