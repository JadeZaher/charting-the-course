import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useConversations, useConversation, useConversationTitle, useWebSocket, useSendMessage } from '@/hooks/use-messaging';
import { QueryState } from '@/components/QueryState';
import { MessageSquare, Plus, Send, Search, Video, Calendar } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/contexts/AuthContext';
import { NewConversationDialog } from '@/components/messaging/NewConversationDialog';
import { LinkifiedText } from '@/components/messaging/LinkifiedText';
import { ConnectionStatus } from '@/components/messaging/ConnectionStatus';
import { ConversationHeading } from '@/components/messaging/ConversationHeading';
import { conversationIdFromQuery, contactMemberFromQuery } from '@/lib/exchange';
import { messagingLocation } from '@/lib/messaging-location';

export default function MessagingLayout() {
  const [, navigate] = useLocation();
  const queryString = useSearch();
  const linkedId = conversationIdFromQuery(queryString);
  const [activeId, setActiveId] = useState<string | null>(linkedId);
  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [contactMember, setContactMember] = useState<string | null>(null);
  const threadHeadingRef = useRef<HTMLHeadingElement>(null);
  // Set when the member opens a conversation; the thread heading takes focus once it renders.
  const focusThreadRef = useRef(false);
  // The thread id a click is writing into the URL, so a stale query cannot switch it back.
  const writingId = useRef<string | null>(null);
  const focusedFromUrl = useRef<string | null>(null);

  const conversationsQuery = useConversations();
  const convData = conversationsQuery.data;
  const conversationQuery = useConversation(activeId || '');
  const activeConv = conversationQuery.data;
  const { connection } = useWebSocket();
  const { member } = useAuth();
  const sendMessageMutation = useSendMessage(activeId || '');
  const titleOf = useConversationTitle();
  const liveRoomsQuery = useQuery({
    queryKey: ['meet', 'live-config'],
    queryFn: () =>
      apiFetch<{
        active_sessions: Array<{ session_id: string; event_id: string; title: string; livekit_room_name: string }>;
      }>('/api/v1/meet/live-config'),
    refetchInterval: 15_000,
  });
  const activeRooms = liveRoomsQuery.data?.active_sessions ?? [];

  const openConversation = (id: string) => {
    focusThreadRef.current = true;
    focusedFromUrl.current = id;
    setActiveId(id);
    const next = messagingLocation(queryString, { conversation: id });
    if (messagingLocation(queryString) === next) {
      writingId.current = null;
      return;
    }
    writingId.current = id;
    navigate(next, { replace: true });
  };

  // `?member=` opens the new-conversation dialog once, and leaves `?conversation=` in place.
  const linkedMember = contactMemberFromQuery(queryString);
  useEffect(() => {
    if (!linkedMember) return;
    setContactMember(linkedMember);
    setShowNewDialog(true);
    navigate(messagingLocation(queryString, { dropMember: true }), { replace: true });
  }, [linkedMember, queryString, navigate]);

  // `/messaging?conversation=<id>` selects that thread on load, refresh, and back/forward.
  useEffect(() => {
    if (!linkedId) return;
    if (writingId.current && writingId.current !== linkedId) return;
    if (writingId.current === linkedId) writingId.current = null;
    if (linkedId !== activeId) setActiveId(linkedId);
    if (focusedFromUrl.current !== linkedId) {
      focusedFromUrl.current = linkedId;
      focusThreadRef.current = true;
    }
  }, [linkedId, activeId]);

  useEffect(() => {
    if (!focusThreadRef.current || !activeConv || activeConv.id !== activeId) return;
    focusThreadRef.current = false;
    threadHeadingRef.current?.focus();
  }, [activeConv, activeId]);

  const conversations = convData?.conversations || [];
  const query = searchQuery.toLowerCase();
  const filtered = searchQuery
    ? conversations.filter(c =>
        titleOf(c).toLowerCase().includes(query) ||
        c.last_message?.toLowerCase().includes(query)
      )
    : conversations;

  const handleSend = () => {
    if (!messageInput.trim() || !activeId) return;
    const content = messageInput;
    setMessageInput('');
    sendMessageMutation.mutate(content);
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      {/* Conversation List */}
      <Card className="w-80 flex flex-col">
        <div className="p-3 border-b space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Messages</h2>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate('/calendar')}
                aria-label="Schedule or join LiveKit meeting"
                title="LiveKit Governance Meetings"
              >
                <Video className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowNewDialog(true)} aria-label="New conversation">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          {activeRooms.length > 0 && (
            <div className="rounded border border-border bg-muted/40 p-2 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                <Video className="h-3 w-3 text-primary" aria-hidden="true" />
                Live Rooms ({activeRooms.length})
              </p>
              {activeRooms.slice(0, 3).map((room) => (
                <div key={room.session_id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">{room.title}</span>
                  <Button
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => navigate(`/meetings/${room.event_id}`)}
                  >
                    Join
                  </Button>
                </div>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search..."
              aria-label="Search conversations"
              className="pl-8"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
        <ScrollArea className="flex-1">
          <QueryState
            query={conversationsQuery}
            isEmpty={(data) => data.conversations.length === 0}
            empty={<p className="text-sm text-muted-foreground text-center py-8">No conversations</p>}
            errorTitle="We couldn't load conversations"
          >
            {() => (
              <>
                {filtered.map(conv => {
                  // Name = title + unread; the preview is the description, not part of the name.
                  const titleId = `conversation-${conv.id}-title`;
                  const unreadId = `conversation-${conv.id}-unread`;
                  const previewId = `conversation-${conv.id}-preview`;
                  return (
                    <button
                      key={conv.id}
                      className={`w-full text-left p-3 border-b hover:bg-muted/50 transition-colors ${
                        activeId === conv.id ? 'bg-muted' : ''
                      }`}
                      onClick={() => openConversation(conv.id)}
                      aria-current={activeId === conv.id ? 'true' : undefined}
                      aria-labelledby={conv.unread_count > 0 ? `${titleId} ${unreadId}` : titleId}
                      aria-describedby={previewId}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <p id={titleId} className="font-medium text-sm truncate">
                          {titleOf(conv)}
                        </p>
                        {conv.unread_count > 0 && (
                          <Badge id={unreadId} variant="default" className="shrink-0 text-xs">
                            {conv.unread_count} unread
                          </Badge>
                        )}
                      </div>
                      <p id={previewId} className="text-xs text-muted-foreground truncate mt-1">
                        {conv.last_message || 'No messages yet'}
                      </p>
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-8">No conversations</p>
                )}
              </>
            )}
          </QueryState>
        </ScrollArea>
      </Card>

      {/* Active Conversation */}
      <Card className="flex-1 flex flex-col">
        {activeConv ? (
          <>
            <div className="p-3 border-b flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 ref={threadHeadingRef} tabIndex={-1} className="font-semibold truncate">
                  <ConversationHeading conversation={activeConv} />
                </h3>
                <ConnectionStatus phase={connection} />
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5"
                onClick={() =>
                  navigate(activeRooms.length > 0 ? `/meetings/${activeRooms[0].event_id}` : '/calendar')
                }
              >
                {activeRooms.length > 0 ? (
                  <>
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    Join Live Room
                  </>
                ) : (
                  <>
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    Schedule Call
                  </>
                )}
              </Button>
            </div>
            <ScrollArea className="flex-1 p-4">
              <div className="space-y-4">
                {activeConv.messages.map(msg => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender_id === member?.id ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[70%] border p-3 ${
                        msg.sender_id === member?.id
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      }`}
                    >
                      <p className="text-xs font-medium mb-1">{msg.sender_name}</p>
                      <p className="text-sm whitespace-pre-wrap"><LinkifiedText text={msg.content} /></p>
                      <p className="text-xs opacity-70 mt-1">
                        {new Date(msg.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
            <div className="p-3 border-t flex gap-2">
              <Input
                value={messageInput}
                onChange={e => setMessageInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
                placeholder="Type a message..."
                aria-label="Message"
              />
              <Button onClick={handleSend} disabled={!messageInput.trim()} aria-label="Send message">
                <Send className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </>
        ) : activeId && conversationQuery.isError ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <p role="alert" className="border-2 border-destructive bg-destructive/10 p-3 text-sm text-destructive">
              We couldn't open this conversation. It may not include you, or it no longer exists.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Select a conversation to start messaging</p>
            </div>
          </div>
        )}
      </Card>

      <NewConversationDialog
        open={showNewDialog}
        initialMemberId={contactMember}
        onOpenChange={open=>{setShowNewDialog(open);if(!open)setContactMember(null);}}
        onCreated={(conversation) => openConversation(conversation.id)}
      />
    </div>
  );
}
