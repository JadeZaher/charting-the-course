import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useVoiceCommand } from '@/hooks/use-meet';

interface VoiceAgentBarProps {
  sessionId: string | null;
  disabled?: boolean;
  onDraftsCreated?: () => void;
}

type SpeechRecognitionCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceAgentBar({ sessionId, disabled = false, onDraftsCreated }: VoiceAgentBarProps) {
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [lastReply, setLastReply] = useState('');
  const [quickCommand, setQuickCommand] = useState('');
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const speechSupported = getSpeechRecognition() !== null;

  const voiceCommand = useVoiceCommand(sessionId);

  const speakReply = (reply: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(reply);
      u.rate = 1.05;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore browser TTS errors
    }
  };

  const dispatchUtterance = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !sessionId) return;
    const res = await voiceCommand.mutateAsync({ text: trimmed });
    setLastReply(res.agent_reply);
    speakReply(res.agent_reply);
    if (res.drafts && res.drafts.length > 0) {
      onDraftsCreated?.();
    }
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
    setInterimText('');
  };

  const startListening = () => {
    const Ctor = getSpeechRecognition();
    if (!Ctor || disabled || !sessionId) return;

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          setInterimText('');
          void dispatchUtterance(transcript);
        } else {
          interim += transcript;
        }
      }
      if (interim) setInterimText(interim);
    };

    rec.onerror = () => {
      setListening(false);
      setInterimText('');
    };

    rec.onend = () => {
      setListening(false);
      setInterimText('');
    };

    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCommand.trim()) return;
    const text = quickCommand;
    setQuickCommand('');
    await dispatchUtterance(text);
  };

  return (
    <div
      className="flex flex-col gap-2 border-2 border-strong-border bg-card p-3"
      data-testid="voice-agent-bar"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={listening ? 'destructive' : 'default'}
          disabled={disabled || !sessionId || !speechSupported}
          onClick={listening ? stopListening : startListening}
          data-testid="voice-listen-btn"
          title={speechSupported ? 'Edge Web Speech Recognition + OpenRouter fallback' : 'Browser speech recognition unavailable; type command below'}
        >
          {listening ? (
            <>
              <MicOff className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Listening…
            </>
          ) : (
            <>
              <Mic className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Voice Agent
            </>
          )}
        </Button>

        <Button
          type="button"
          size="icon"
          variant={ttsEnabled ? 'default' : 'outline'}
          className="h-8 w-8"
          onClick={() => setTtsEnabled((v) => !v)}
          aria-label={ttsEnabled ? 'Mute voice replies' : 'Enable spoken voice replies'}
          title={ttsEnabled ? 'Spoken replies on' : 'Spoken replies off'}
          data-testid="voice-tts-btn"
        >
          {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </Button>

        <form onSubmit={handleQuickSubmit} className="flex min-w-[220px] flex-1 items-center gap-1.5">
          <Input
            className="h-8 text-xs"
            value={quickCommand}
            onChange={(e) => setQuickCommand(e.target.value)}
            disabled={disabled || !sessionId || voiceCommand.isPending}
            placeholder='Say or type: "Hey NEOS, create domain Treasury" · "run audit" · "create proposal…"'
            data-testid="voice-command-input"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="h-8 px-2.5 text-xs"
            disabled={disabled || !sessionId || !quickCommand.trim() || voiceCommand.isPending}
            data-testid="voice-command-submit-btn"
          >
            <Sparkles className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Run
          </Button>
        </form>

        <Badge variant="outline" className="hidden text-[10px] sm:inline-flex">
          Edge STT · OpenRouter Fallback
        </Badge>
      </div>

      {(interimText || lastReply) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
          {interimText ? (
            <span className="italic text-foreground" data-testid="voice-interim-caption">
              “{interimText}”
            </span>
          ) : (
            <span className="text-muted-foreground" data-testid="voice-agent-reply">
              <strong className="text-foreground">NEOS:</strong> {lastReply}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
