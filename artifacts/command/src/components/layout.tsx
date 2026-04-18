import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Users, 
  MessageSquare, 
  Activity,
  Settings as SettingsIcon,
  Menu,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navigation = [
    { name: "Boardroom", href: "/", icon: LayoutDashboard },
    { name: "Talk to CEO", href: "/chat", icon: MessageSquare },
    { name: "Activity Feed", href: "/feed", icon: Activity },
    { name: "Settings", href: "/settings", icon: SettingsIcon },
  ];

  return (
    <div className="min-h-[100dvh] flex bg-background text-foreground">
      {/* Mobile sidebar toggle */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 border-b border-border bg-background/80 backdrop-blur-sm z-50 flex items-center justify-between px-4">
        <div className="flex items-center gap-2 font-mono font-bold tracking-tight">
          <div className="w-4 h-4 rounded-sm bg-primary animate-pulse" />
          NEXGEN AI
        </div>
        <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
          {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 z-40 w-64 border-r border-border bg-card/50 backdrop-blur-xl transform transition-transform duration-200 ease-in-out
        md:translate-x-0 md:static md:block
        ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"}
      `}>
        <div className="h-full flex flex-col">
          <div className="h-16 hidden md:flex items-center px-6 border-b border-border">
            <div className="flex items-center gap-3 font-mono font-bold tracking-widest text-lg">
              <div className="w-3 h-3 bg-primary" style={{ boxShadow: "0 0 10px var(--primary)" }} />
              NEXGEN
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-2">
            <div className="text-xs font-mono text-muted-foreground mb-4 px-2 uppercase tracking-wider">Navigation</div>
            {navigation.map((item) => {
              const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
              return (
                <Link key={item.name} href={item.href} onClick={() => setIsMobileMenuOpen(false)}>
                  <div className={`
                    flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200 cursor-pointer
                    ${isActive 
                      ? "bg-primary/10 text-primary font-medium border border-primary/20" 
                      : "text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent"}
                  `}>
                    <item.icon className="h-4 w-4" />
                    {item.name}
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              SYSTEM ONLINE
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 pt-16 md:pt-0 overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}
