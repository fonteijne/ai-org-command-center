import {
  useListActivityFeed,
  useListAgents,
  getListActivityFeedQueryKey,
  getListAgentsQueryKey,
} from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Activity,
  Clock,
  ShieldAlert,
  Zap,
  Network,
  Goal,
  CheckCircle,
  Target,
  MessageSquare,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { listActivityFeed } from "@workspace/api-client-react";
import type { ActivityFeedPage } from "@workspace/api-client-react";

const EVENT_ICONS: Record<string, LucideIcon> = {
  message: MessageSquare,
  delegation: Network,
  kpi_update: Target,
  focus_change: Goal,
  completion: CheckCircle,
  autonomous_tick: Zap,
  tool_use: Activity,
  budget_warning: ShieldAlert,
};

const PAGE_SIZE = 50;

export default function Feed() {
  const [filter, setFilter] = useState("all");
  const [cursor, setCursor] = useState<string | undefined>(undefined);

  const { data: agents } = useListAgents({
    query: { queryKey: getListAgentsQueryKey() },
  });

  const params = { limit: PAGE_SIZE, cursor };
  const { data: page, isFetching } = useQuery<ActivityFeedPage>({
    queryKey: getListActivityFeedQueryKey(params),
    queryFn: () => listActivityFeed(params),
    refetchInterval: cursor ? false : 3000,
    placeholderData: (prev) => prev,
  });

  const items = page?.items ?? [];
  const filteredFeed = items.filter(
    (event) => filter === "all" || event.eventType === filter,
  );

  return (
    <div className="p-4 sm:p-6 md:p-10 space-y-4 sm:space-y-6 max-w-5xl mx-auto h-[calc(100dvh-4rem)] md:h-[calc(100vh-4rem)] flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <Activity className="w-6 h-6 text-primary shrink-0" />
            Org Activity Stream
          </h1>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {cursor && (
            <Button
              variant="ghost"
              size="sm"
              className="font-mono text-xs"
              onClick={() => setCursor(undefined)}
              data-testid="button-feed-reset"
            >
              ← LATEST
            </Button>
          )}
          <div className="flex-1 sm:flex-none sm:w-48">
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="font-mono text-xs bg-card/50">
                <SelectValue placeholder="Filter events" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">ALL EVENTS</SelectItem>
                <SelectItem value="message">MESSAGES</SelectItem>
                <SelectItem value="delegation">DELEGATIONS</SelectItem>
                <SelectItem value="focus_change">FOCUS CHANGES</SelectItem>
                <SelectItem value="kpi_update">KPI UPDATES</SelectItem>
                <SelectItem value="completion">COMPLETIONS</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto sm:pr-4 space-y-4 pb-6 sm:pb-10">
        <AnimatePresence initial={false}>
          {filteredFeed.map((event) => {
            const Icon = EVENT_ICONS[event.eventType] ?? Activity;
            const agent = agents?.find((a) => a.id === event.agentId);

            return (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, height: 0, scale: 0.95 }}
                animate={{ opacity: 1, height: "auto", scale: 1 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <Card className="bg-card/40 backdrop-blur border-border/50 overflow-hidden group">
                  <div className="flex">
                    <div className="w-12 shrink-0 flex flex-col items-center py-4 border-r border-border/30 bg-muted/10">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor: `${agent?.accentColor ?? "#666"}20`,
                          color: agent?.accentColor ?? "#666",
                        }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex-1 p-4">
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-semibold text-sm"
                            style={{ color: agent?.accentColor ?? undefined }}
                          >
                            {agent?.name ?? `Agent ${event.agentId}`}
                          </span>
                          <span className="text-muted-foreground text-xs font-mono">•</span>
                          <Badge
                            variant="outline"
                            className="font-mono text-[9px] uppercase border-border/50 text-muted-foreground"
                          >
                            {event.eventType.replace("_", " ")}
                          </Badge>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {format(new Date(event.createdAt), "HH:mm:ss")}
                        </span>
                      </div>
                      <div className="font-medium text-sm text-foreground mb-1">{event.title}</div>
                      <div className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap font-mono text-xs p-3 bg-muted/20 rounded border border-border/30">
                        {event.description}
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {!filteredFeed.length && !isFetching && (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground opacity-50">
            <Activity className="w-10 h-10 mb-2" />
            <div className="font-mono text-sm">NO EVENTS FOUND</div>
          </div>
        )}

        {page?.nextCursor && (
          <div className="flex justify-center pt-4">
            <Button
              variant="outline"
              size="sm"
              className="font-mono text-xs"
              onClick={() => setCursor(page.nextCursor ?? undefined)}
              disabled={isFetching}
              data-testid="button-feed-next"
            >
              {isFetching ? "LOADING..." : "LOAD OLDER →"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
