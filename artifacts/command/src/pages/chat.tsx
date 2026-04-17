import { useState, useRef, useEffect } from "react";
import { useListAgents, useListAnthropicConversations, useCreateAnthropicConversation, useGetAnthropicConversation, getListAnthropicConversationsQueryKey, getGetAnthropicConversationQueryKey } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Plus, MessageSquare, Briefcase } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

export default function Chat() {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: agents } = useListAgents();
  const ceo = agents?.find(a => a.role === "CEO");

  const { data: conversations } = useListAnthropicConversations({ agentId: ceo?.id }, {
    query: { enabled: !!ceo?.id }
  });

  const { data: activeConv } = useGetAnthropicConversation(activeId!, {
    query: { enabled: !!activeId }
  });

  const createConv = useCreateAnthropicConversation();

  const handleCreate = () => {
    if (!ceo) return;
    createConv.mutate({ data: { title: "New Conversation", agentId: ceo.id } }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getListAnthropicConversationsQueryKey() });
        setActiveId(res.id);
      }
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeId || isStreaming) return;
    
    const userMsg = input;
    setInput("");
    setIsStreaming(true);
    setStreamedText("");

    // Optimistically update cache with user msg
    queryClient.setQueryData(getGetAnthropicConversationQueryKey(activeId), (old: any) => {
      if (!old) return old;
      return {
        ...old,
        messages: [...old.messages, { id: Date.now(), role: 'user', content: userMsg, createdAt: new Date().toISOString() }]
      };
    });

    try {
      const response = await fetch(`/api/anthropic/conversations/${activeId}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream"
        },
        body: JSON.stringify({ content: userMsg })
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6).trim();
            if (!dataStr) continue;
            try {
              const data = JSON.parse(dataStr);
              if (data.type === 'delta') {
                setStreamedText(prev => prev + data.text);
              } else if (data.type === 'done') {
                setIsStreaming(false);
                queryClient.invalidateQueries({ queryKey: getGetAnthropicConversationQueryKey(activeId) });
              }
            } catch (e) {}
          }
        }
      }
    } catch (err) {
      console.error(err);
      setIsStreaming(false);
      queryClient.invalidateQueries({ queryKey: getGetAnthropicConversationQueryKey(activeId) });
    }
  };

  // Auto scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeConv?.messages, streamedText]);

  return (
    <div className="flex h-[calc(100vh-4rem)] max-h-screen overflow-hidden">
      {/* Sidebar */}
      <div className="w-80 border-r border-border/50 bg-card/20 backdrop-blur flex flex-col">
        <div className="p-4 border-b border-border/50">
          <Button onClick={handleCreate} className="w-full font-mono text-xs" variant="secondary">
            <Plus className="w-4 h-4 mr-2" /> NEW CONSULTATION
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-2">
            {conversations?.map((conv) => (
              <div 
                key={conv.id}
                onClick={() => setActiveId(conv.id)}
                className={`p-3 rounded-md cursor-pointer transition-colors border text-sm ${
                  activeId === conv.id 
                    ? "bg-primary/10 border-primary/30 text-foreground" 
                    : "border-transparent text-muted-foreground hover:bg-accent/10"
                }`}
              >
                <div className="font-medium truncate mb-1">{conv.title}</div>
                <div className="text-[10px] font-mono opacity-50">
                  {format(new Date(conv.createdAt), 'MMM d, yyyy')}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Main Chat */}
      <div className="flex-1 flex flex-col bg-background/50 relative">
        {activeId ? (
          <>
            <div className="p-4 border-b border-border/50 bg-card/20 backdrop-blur flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                  MC
                </div>
                <div>
                  <div className="font-semibold text-sm">Marcus Chen</div>
                  <div className="text-xs text-muted-foreground font-mono">CEO, NexGen AI</div>
                </div>
              </div>
            </div>

            <ScrollArea className="flex-1 p-6" ref={scrollRef}>
              <div className="max-w-3xl mx-auto space-y-6 pb-20">
                {activeConv?.messages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-lg p-4 text-sm whitespace-pre-wrap leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-primary/20 border border-primary/30 text-foreground' 
                        : 'bg-card border border-border/50 text-foreground/90 font-mono text-xs'
                    }`}>
                      {msg.content}
                    </div>
                  </div>
                ))}
                
                {isStreaming && (
                  <div className="flex justify-start">
                    <div className="max-w-[80%] rounded-lg p-4 bg-card border border-border/50 text-foreground/90 font-mono text-xs whitespace-pre-wrap leading-relaxed">
                      {streamedText}
                      <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1 align-middle" />
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            <div className="p-4 border-t border-border/50 bg-background/80 backdrop-blur z-10 absolute bottom-0 left-0 right-0">
              <form onSubmit={handleSend} className="max-w-3xl mx-auto relative flex items-center">
                <Input 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Discuss strategy with Marcus..."
                  className="pr-12 bg-card/50 border-border/50 h-12"
                  disabled={isStreaming}
                />
                <Button 
                  type="submit" 
                  size="icon" 
                  variant="ghost" 
                  className="absolute right-2 text-primary hover:text-primary hover:bg-primary/10"
                  disabled={!input.trim() || isStreaming}
                >
                  <Send className="w-5 h-5" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
            <Briefcase className="w-16 h-16 opacity-20 mb-4" />
            <div className="font-mono text-sm">SELECT OR START A CONSULTATION</div>
          </div>
        )}
      </div>
    </div>
  );
}
