import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetSettings,
  useUpdateSettings,
  testSettings,
  getGetSettingsQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, XCircle, Loader2, KeyRound } from "lucide-react";

function SourceBadge({ source }: { source: "db" | "env" | "none" }) {
  if (source === "db") {
    return <Badge variant="secondary" className="font-mono text-[10px]">FROM SETTINGS</Badge>;
  }
  if (source === "env") {
    return <Badge variant="outline" className="font-mono text-[10px]">FROM ENV</Badge>;
  }
  return <Badge variant="outline" className="font-mono text-[10px] text-muted-foreground">NOT SET</Badge>;
}

export default function SettingsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: status, isLoading } = useGetSettings();

  const [apiKey, setApiKey] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (status) {
      setBaseUrl(status.baseUrl ?? "");
    }
  }, [status?.baseUrl]);

  const update = useUpdateSettings({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
        setApiKey("");
        setAuthToken("");
        toast({ title: "Settings saved", description: "Anthropic credentials updated." });
      },
      onError: (err: unknown) => {
        toast({
          title: "Save failed",
          description: err instanceof Error ? err.message : "Unknown error",
          variant: "destructive",
        });
      },
    },
  });

  const handleSave = () => {
    const body: Record<string, string | null> = {};
    if (apiKey.trim()) body.anthropicApiKey = apiKey.trim();
    if (authToken.trim()) body.anthropicAuthToken = authToken.trim();
    // baseUrl: explicit empty string clears, anything else updates
    if (baseUrl !== (status?.baseUrl ?? "")) {
      body.anthropicBaseUrl = baseUrl.trim() === "" ? null : baseUrl.trim();
    }
    if (Object.keys(body).length === 0) {
      toast({ title: "Nothing to save", description: "Enter a key or change a field first." });
      return;
    }
    update.mutate({ data: body });
  };

  const handleClear = (field: "anthropicApiKey" | "anthropicAuthToken") => {
    update.mutate({ data: { [field]: null } });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testSettings();
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        error: err instanceof Error ? err.message : "Test failed",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-3xl mx-auto w-full">
      <div className="mb-6 md:mb-8">
        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground mb-2 uppercase tracking-wider">
          <KeyRound className="h-3 w-3" />
          Configuration
        </div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure how this Command Center authenticates with Anthropic.
        </p>
      </div>

      {isLoading || !status ? (
        <div className="flex items-center justify-center p-12 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Anthropic credentials
              {status.hasApiKey || status.hasAuthToken ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              ) : (
                <XCircle className="h-5 w-5 text-amber-500" />
              )}
            </CardTitle>
            <CardDescription>
              Values entered here are stored in the database and override any
              matching environment variables. Leaving a field blank keeps the
              current value.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* API Key */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="api-key">Console API key</Label>
                <SourceBadge source={status.apiKeySource} />
              </div>
              {status.hasApiKey && status.apiKeyMasked && (
                <p className="text-xs font-mono text-muted-foreground">
                  Current: {status.apiKeyMasked}
                </p>
              )}
              <div className="flex gap-2">
                <Input
                  id="api-key"
                  type="password"
                  autoComplete="off"
                  placeholder="sk-ant-…"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                {status.apiKeySource === "db" && (
                  <Button
                    variant="outline"
                    onClick={() => handleClear("anthropicApiKey")}
                    disabled={update.isPending}
                  >
                    Clear
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Get one from{" "}
                <a
                  href="https://console.anthropic.com/settings/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  console.anthropic.com → API Keys
                </a>
                .
              </p>
            </div>

            {/* Auth token */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-token">OAuth bearer token (optional)</Label>
                <SourceBadge source={status.authTokenSource} />
              </div>
              <div className="flex gap-2">
                <Input
                  id="auth-token"
                  type="password"
                  autoComplete="off"
                  placeholder="For Claude subscription / Claude Code"
                  value={authToken}
                  onChange={(e) => setAuthToken(e.target.value)}
                />
                {status.authTokenSource === "db" && (
                  <Button
                    variant="outline"
                    onClick={() => handleClear("anthropicAuthToken")}
                    disabled={update.isPending}
                  >
                    Clear
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Use this only if you authenticate via a Claude.ai subscription
                instead of a console API key.
              </p>
            </div>

            {/* Base URL */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="base-url">Base URL (optional)</Label>
                <SourceBadge source={status.baseUrlSource} />
              </div>
              <Input
                id="base-url"
                type="text"
                placeholder="https://api.anthropic.com"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Override only if you proxy Anthropic through another host.
              </p>
            </div>

            {testResult && (
              <Alert variant={testResult.ok ? "default" : "destructive"}>
                <AlertDescription className="font-mono text-xs">
                  {testResult.ok ? (
                    <>
                      ✓ Live call succeeded
                      {testResult.model && <> with <strong>{testResult.model}</strong></>}
                      {testResult.inputTokens != null && (
                        <> ({testResult.inputTokens} in / {testResult.outputTokens} out tokens)</>
                      )}
                    </>
                  ) : (
                    <>✗ {testResult.error ?? "Unknown error"}</>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col-reverse md:flex-row gap-2 pt-2">
              <Button
                variant="outline"
                onClick={handleTest}
                disabled={testing || (!status.hasApiKey && !status.hasAuthToken)}
              >
                {testing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Testing…
                  </>
                ) : (
                  "Test connection"
                )}
              </Button>
              <Button
                onClick={handleSave}
                disabled={update.isPending}
                className="md:ml-auto"
              >
                {update.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save settings"
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
