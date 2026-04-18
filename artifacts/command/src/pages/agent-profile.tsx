import { useParams } from "wouter";
import {
  useGetAgent,
  useUpdateAgent,
  useTriggerAgentHeartbeat,
  useListActivityFeed,
  useListDelegations,
  getGetAgentQueryKey,
  getListActivityFeedQueryKey,
} from "@workspace/api-client-react";
import type { UpdateAgentBody } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrainCircuit, Activity, Clock, Zap, Target, Network, Settings2 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

export default function AgentProfile() {
  const { id } = useParams<{ id: string }>();
  const agentId = parseInt(id || "0", 10);
  const { toast } = useToast();

  const { data: detail, isLoading } = useGetAgent(agentId, {
    query: { queryKey: getGetAgentQueryKey(agentId), refetchInterval: 5000, enabled: !!agentId },
  });

  const { data: feedPage } = useListActivityFeed(
    { limit: 20, agentId },
    {
      query: {
        queryKey: getListActivityFeedQueryKey({ limit: 20, agentId }),
        refetchInterval: 5000,
        enabled: !!agentId,
      },
    },
  );
  const feed = feedPage?.items;

  const updateAgent = useUpdateAgent();
  const triggerHeartbeat = useTriggerAgentHeartbeat();

  const [localBudgetDaily, setLocalBudgetDaily] = useState("");
  const [localBudgetMonthly, setLocalBudgetMonthly] = useState("");

  useEffect(() => {
    if (detail?.agent) {
      setLocalBudgetDaily(detail.agent.dailyTokenBudget.toString());
      setLocalBudgetMonthly(detail.agent.monthlyTokenBudget.toString());
    }
  }, [detail?.agent]);

  if (isLoading || !detail) {
    return <div className="p-10 flex items-center justify-center font-mono text-sm">INITIALIZING PROFILE...</div>;
  }

  const { agent, kpis, usage } = detail;
  const isBudgetWarning = usage.dailyPercent >= 80;

  const handleUpdateConfig = (updates: UpdateAgentBody) => {
    updateAgent.mutate({ id: agentId, data: updates }, {
      onSuccess: () => {
        toast({ title: "Configuration updated" });
      }
    });
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 space-y-6 md:space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 md:gap-6">
        <div className="flex items-start gap-4 sm:gap-6 min-w-0">
          <div
            className="w-16 h-16 sm:w-24 sm:h-24 rounded-lg flex items-center justify-center text-xl sm:text-3xl font-bold shadow-lg border border-border shrink-0"
            style={{ backgroundColor: `${agent.accentColor}20`, color: agent.accentColor }}
          >
            {agent.name.split(' ').map(n => n[0]).join('')}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground break-words">{agent.name}</h1>
              <Badge variant={agent.status === "idle" ? "secondary" : "default"} className="font-mono text-xs">
                {agent.status.toUpperCase()}
              </Badge>
            </div>
            <p className="text-base sm:text-lg text-muted-foreground">{agent.title}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 sm:mt-3 text-xs sm:text-sm font-mono text-muted-foreground">
              <span className="flex items-center gap-1.5"><Target className="w-4 h-4" /> {agent.role}</span>
              <span className="flex items-center gap-1.5"><BrainCircuit className="w-4 h-4" /> {agent.selectedModel}</span>
            </div>
          </div>
        </div>

        <Button
          onClick={() => triggerHeartbeat.mutate({ id: agentId })}
          disabled={triggerHeartbeat.isPending}
          variant="outline"
          className="font-mono w-full md:w-auto shrink-0"
        >
          <Zap className="w-4 h-4 mr-2" />
          MANUAL TICK
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
        <Card className="md:col-span-2 bg-card/40 backdrop-blur border-border/50">
          <CardHeader>
            <CardTitle className="text-sm font-mono text-muted-foreground">SYSTEM PROMPT & BIO</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <div className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">{agent.bio}</div>
            </div>
            <div className="p-4 bg-muted/30 rounded-md border border-border/50 font-mono text-xs text-muted-foreground whitespace-pre-wrap">
              {agent.systemPrompt}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="bg-card/40 backdrop-blur border-border/50">
            <CardHeader>
              <CardTitle className="text-sm font-mono text-muted-foreground">TOKEN USAGE</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span>Daily Budget</span>
                  <span className="font-mono">{usage.dailyPercent.toFixed(1)}%</span>
                </div>
                <Progress value={usage.dailyPercent} className={`h-2 ${isBudgetWarning ? "bg-destructive/20" : ""}`} />
                <div className="text-xs text-muted-foreground mt-2 font-mono flex justify-between">
                  <span>{(usage.dailyTokensUsed / 1000).toFixed(1)}k used</span>
                  <span>{(usage.dailyTokenBudget / 1000).toFixed(1)}k limit</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span>Monthly Budget</span>
                  <span className="font-mono">{usage.monthlyPercent.toFixed(1)}%</span>
                </div>
                <Progress value={usage.monthlyPercent} className="h-2" />
                <div className="text-xs text-muted-foreground mt-2 font-mono flex justify-between">
                  <span>{(usage.monthlyTokensUsed / 1000000).toFixed(2)}M used</span>
                  <span>{(usage.monthlyTokenBudget / 1000000).toFixed(2)}M limit</span>
                </div>
              </div>

              {usage.budgetReached && (
                <div className="p-3 bg-destructive/10 border border-destructive/30 rounded text-destructive text-xs font-mono flex items-center justify-center gap-2">
                  BUDGET REACHED — PAUSED
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card/40 backdrop-blur border-border/50">
            <CardHeader>
              <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                <Settings2 className="w-4 h-4" /> CONFIGURATION
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs">Language Model</Label>
                <Select 
                  value={agent.selectedModel} 
                  onValueChange={(val) => handleUpdateConfig({ selectedModel: val })}
                >
                  <SelectTrigger className="font-mono text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="claude-haiku-4-6">claude-haiku-4-6</SelectItem>
                    <SelectItem value="claude-sonnet-4-6">claude-sonnet-4-6</SelectItem>
                    <SelectItem value="claude-opus-4-6">claude-opus-4-6</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Daily Budget (Tokens)</Label>
                <div className="flex gap-2">
                  <Input 
                    type="number" 
                    value={localBudgetDaily} 
                    onChange={e => setLocalBudgetDaily(e.target.value)}
                    className="font-mono text-xs"
                  />
                  <Button size="sm" variant="secondary" onClick={() => handleUpdateConfig({ dailyTokenBudget: parseInt(localBudgetDaily, 10) })}>Save</Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Monthly Budget (Tokens)</Label>
                <div className="flex gap-2">
                  <Input 
                    type="number" 
                    value={localBudgetMonthly} 
                    onChange={e => setLocalBudgetMonthly(e.target.value)}
                    className="font-mono text-xs"
                  />
                  <Button size="sm" variant="secondary" onClick={() => handleUpdateConfig({ monthlyTokenBudget: parseInt(localBudgetMonthly, 10) })}>Save</Button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-border/50">
                <Label className="text-xs">Autonomy Enabled</Label>
                <Switch 
                  checked={agent.autonomyEnabled} 
                  onCheckedChange={(val) => handleUpdateConfig({ autonomyEnabled: val })}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Tabs defaultValue="feed" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="feed" className="font-mono text-xs">ACTIVITY FEED</TabsTrigger>
          <TabsTrigger value="kpis" className="font-mono text-xs">KPIS & METRICS</TabsTrigger>
        </TabsList>
        
        <TabsContent value="feed">
          <Card className="bg-card/40 backdrop-blur border-border/50">
            <CardContent className="p-0">
              <div className="divide-y divide-border/30">
                {feed?.map((event) => (
                  <div key={event.id} className="p-4 hover:bg-accent/5 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="outline" className="font-mono text-[10px] uppercase">
                        {event.eventType.replace('_', ' ')}
                      </Badge>
                      <span className="text-xs text-muted-foreground font-mono">
                        {format(new Date(event.createdAt), 'MMM d, HH:mm:ss')}
                      </span>
                    </div>
                    <div className="font-medium text-sm mb-1">{event.title}</div>
                    <div className="text-muted-foreground text-xs">{event.description}</div>
                  </div>
                ))}
                {!feed?.length && (
                  <div className="p-10 text-center text-muted-foreground font-mono text-sm">NO ACTIVITY</div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="kpis">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kpis?.map((kpi) => (
              <Card key={kpi.id} className="bg-card/40 backdrop-blur border-border/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-mono text-muted-foreground">{kpi.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-end gap-3">
                    <div className="text-3xl font-bold">{kpi.value}</div>
                    <div className="text-sm text-muted-foreground mb-1">{kpi.unit}</div>
                    {kpi.trend === 'up' && <span className="text-emerald-500 text-xs font-mono mb-1 ml-auto">↑ UP</span>}
                    {kpi.trend === 'down' && <span className="text-destructive text-xs font-mono mb-1 ml-auto">↓ DOWN</span>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
