import { useState, useRef, useEffect } from "react";
import {
  useListAgents,
  useListAnthropicConversations,
  useCreateAnthropicConversation,
  useGetAnthropicConversation,
  getListAgentsQueryKey,
  getListAnthropicConversationsQueryKey,
  getGetAnthropicConversationQueryKey,
} from "@workspace/api-client-react";
import type { AnthropicConversationWithMessages } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Plus, Briefcase, ArrowLeft, MessageSquare } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "complete" }
  | { type: "error"; message?: string };

export default function Chat() {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: agents } = useListAgents({
    query: { queryKey: getListAgentsQueryKey() },
  });
  const ceo = agents?.find((a) => a.role === "CEO");

  const { data: conversations } = useListAnthropicConversations(
    { agentId: ceo?.id },
    {
      query: {
        queryKey: getListAnthropicConversationsQueryKey({ agentId: ceo?.id }),
        enabled: !!ceo?.id,
      },
    },
  );

  const { data: activeConv } = useGetAnthropicConversation(activeId ?? 0, {
    query: {
      queryKey: getGetAnthropicConversationQueryKey(activeId ?? 0),
      enabled: !!activeId,
    },
  });

  const createConv = useCreateAnthropicConversation();

  const handleCreate = () => {
    if (!ceo) return;
    createConv.mutate(
      { data: { title: "New Consultation", agentId: ceo.id } },
      {
        onSuccess: (res) => {
          queryClient.invalidateQueries({
            queryKey: getListAnthropicConversationsQueryKey({ agentId: ceo.id }),
          });
          setActiveId(res.id);
        },
      },
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeId || isStreaming) return;

    const convId = activeId;
    const userMsg = input;
    setInput("");
    setIsStreaming(true);
    setStreamedText("");

    queryClient.setQueryData<AnthropicConversationWithMessages>(
      getGetAnthropicConversationQueryKey(convId),
      (old) => {
        if (!old) return old;
        return {
          ...old,
          messages: [
            ...old.messages,
            {
              id: Date.now(),
              conversationId: convId,
              role: "user",
              content: userMsg,
              createdAt: new Date().toISOString(),
            },
          ],
        };
      },
    );

    try {
      const response = await fetch(`/api/anthropic/conversations/${convId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ content: userMsg }),
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const processBlock = (block: string) => {
        const dataLines = block
          .split("\n")
          .filter((l) => l.startsWith("data: "))
          .map((l) => l.slice(6));
        if (dataLines.length === 0) return;
        const dataStr = dataLines.join("\n").trim();
        if (!dataStr) return;
        let evt: StreamEvent;
        try {
          evt = JSON.parse(dataStr) as StreamEvent;
        } catch {
          return;
        }
        if (evt.type === "delta") {
          setStreamedText((prev) => prev + evt.text);
        } else if (evt.type === "done" || evt.type === "complete") {
          queryClient.invalidateQueries({
            queryKey: getGetAnthropicConversationQueryKey(convId),
          });
        } else if (evt.type === "error") {
          console.error("Stream error:", evt.message);
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          const remainder = buffer.trim();
          if (remainder) processBlock(remainder);
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        let sepIdx: number;
        while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
          const block = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          processBlock(block);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsStreaming(false);
      setStreamedText("");
      queryClient.invalidateQueries({
        queryKey: getGetAnthropicConversationQueryKey(convId),
      });
    }
  };

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const viewport = root.querySelector<HTMLElement>(
      "[data-radix-scroll-area-viewport]",
    );
    const target = viewport ?? root;
    target.scrollTop = target.scrollHeight;
  }, [activeConv?.messages, streamedText]);

  // On mobile (md breakpoint), show only one pane at a time:
  //   - list when no conversation is active
  //   - chat when a conversation is active (with back arrow)
  // On desktop, show both side-by-side.
  const showListOnMobile = activeId === null;

  return (
    <div className="flex h-[calc(100dvh-4rem)] md:h-[calc(100vh-4rem)] max-h-[100dvh] overflow-hidden">
      {/* Sidebar: always visible on md+, conditionally on mobile */}
      <div
        className={`${showListOnMobile ? "flex" : "hidden"} md:flex w-full md:w-80 shrink-0 border-r border-border/50 bg-card/20 backdrop-blur flex-col`}
      >
        <div className="p-3 sm:p-4 border-b border-border/50">
          <Button
            onClick={handleCreate}
            className="w-full font-mono text-xs"
            variant="secondary"
            data-testid="button-new-consultation"
          >
            <Plus className="w-4 h-4 mr-2" /> NEW CONSULTATION
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-2">
            {conversations?.map((conv) => (
              <button
                type="button"
                key={conv.id}
                onClick={() => setActiveId(conv.id)}
                className={`w-full text-left p-3 rounded-md cursor-pointer transition-colors border text-sm ${
                  activeId === conv.id
                    ? "bg-primary/10 border-primary/30 text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-accent/10"
                }`}
                data-testid={`conversation-${conv.id}`}
              >
                <div className="font-medium truncate mb-1">{conv.title}</div>
                <div className="text-[10px] font-mono opacity-50">
                  {format(new Date(conv.createdAt), "MMM d, yyyy")}
                </div>
              </button>
            ))}
            {!conversations?.length && (
              <div className="p-6 text-center text-muted-foreground font-mono text-xs flex flex-col items-center gap-2">
                <MessageSquare className="w-8 h-8 opacity-30" />
                NO CONSULTATIONS YET
              </div>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Main chat pane */}
      <div
        className={`${showListOnMobile ? "hidden" : "flex"} md:flex flex-1 flex-col bg-background/50 min-w-0`}
      >
        {activeId ? (
          <>
            <div className="p-3 sm:p-4 border-b border-border/50 bg-card/20 backdrop-blur flex items-center gap-3 z-10 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="md:hidden -ml-1 shrink-0"
                onClick={() => setActiveId(null)}
                data-testid="button-back-to-list"
                aria-label="Back to consultations"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold shrink-0">
                {ceo ? ceo.name.split(" ").map((n) => n[0]).join("") : "CEO"}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">{ceo?.name ?? "CEO"}</div>
                <div className="text-xs text-muted-foreground font-mono truncate">
                  {ceo?.title ?? "Chief Executive"}
                </div>
              </div>
            </div>

            <ScrollArea className="flex-1 min-h-0" ref={scrollRef}>
              <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 px-3 sm:px-6 py-4 sm:py-6">
                {activeConv?.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[80%] rounded-lg p-3 sm:p-4 text-sm whitespace-pre-wrap break-words leading-relaxed ${
                        msg.role === "user"
                          ? "bg-primary/20 border border-primary/30 text-foreground"
                          : "bg-card border border-border/50 text-foreground/90 font-mono text-xs"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                ))}

                {isStreaming && streamedText && (
                  <div className="flex justify-start">
                    <div className="max-w-[88%] sm:max-w-[80%] rounded-lg p-3 sm:p-4 bg-card border border-border/50 text-foreground/90 font-mono text-xs whitespace-pre-wrap break-words leading-relaxed">
                      {streamedText}
                      <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1 align-middle" />
                    </div>
                  </div>
                )}
                {isStreaming && !streamedText && (
                  <div className="flex justify-start">
                    <div className="rounded-lg p-3 sm:p-4 bg-card border border-border/50 text-muted-foreground font-mono text-xs">
                      thinking…
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            <div className="p-3 sm:p-4 border-t border-border/50 bg-background/80 backdrop-blur shrink-0 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
              <form onSubmit={handleSend} className="max-w-3xl mx-auto relative flex items-center gap-2">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Discuss strategy with the CEO..."
                  className="pr-12 bg-card/50 border-border/50 h-12 text-base"
                  disabled={isStreaming}
                  data-testid="input-chat"
                />
                <Button
                  type="submit"
                  size="icon"
                  variant="ghost"
                  className="absolute right-1 text-primary hover:text-primary hover:bg-primary/10"
                  disabled={!input.trim() || isStreaming}
                  data-testid="button-send"
                >
                  <Send className="w-5 h-5" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-6 text-center">
            <Briefcase className="w-16 h-16 opacity-20 mb-4" />
            <div className="font-mono text-sm">SELECT OR START A CONSULTATION</div>
          </div>
        )}
      </div>
    </div>
  );
}
