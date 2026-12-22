import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiErrorMessage } from '@/lib/api-error-message';
import { fetchNodeAdminContacts, sendNodeAdminMessage, upsertNodeAdminContact } from '@/lib/node-admin-api';
import { keys } from '@/lib/query-keys';
import type { NodeAdminContactRow, NodeAdminMessageResponse } from '@/types/node-admin';

const selectClass = 'min-h-11 w-full border border-input bg-background px-3 py-2 text-sm';

export function NodeOperatorMessaging({
  owner,
  organizations,
}: {
  owner: string;
  organizations: Array<{ id: string; name: string }>;
}) {
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<'ecosystem' | 'users' | 'all'>('ecosystem');
  const [ecosystemId, setEcosystemId] = useState(organizations[0]?.id ?? '');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [sendInApp, setSendInApp] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://neos.primusneo.com/dashboard');
  const [messageResult, setMessageResult] = useState<NodeAdminMessageResponse | null>(null);

  const [contactOrg, setContactOrg] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [editingUser, setEditingUser] = useState<NodeAdminContactRow | null>(null);
  const [contactChannel, setContactChannel] = useState<'email' | 'sms'>('email');
  const [contactDest, setContactDest] = useState('');

  const contacts = useQuery({
    queryKey: [...keys.nodeAdmin.all, owner, 'contacts', contactOrg, contactSearch],
    queryFn: () => fetchNodeAdminContacts({ organization_id: contactOrg || undefined, q: contactSearch || undefined }),
  });

  const saveContact = useMutation({
    mutationFn: upsertNodeAdminContact,
    onSuccess: async () => {
      setEditingUser(null);
      setContactDest('');
      await queryClient.invalidateQueries({ queryKey: [...keys.nodeAdmin.all, owner, 'contacts'] });
    },
  });

  const sendMessage = useMutation({
    mutationFn: sendNodeAdminMessage,
    onSuccess: result => {
      setMessageResult(result);
    },
  });

  function toggleUser(uid: string) {
    setSelectedUserIds(curr => (curr.includes(uid) ? curr.filter(id => id !== uid) : [...curr, uid]));
  }

  const channels: Array<'in_app' | 'email'> = [
    ...(sendInApp ? (['in_app'] as const) : []),
    ...(sendEmail ? (['email'] as const) : []),
  ];

  const canSend =
    channels.length > 0 &&
    subject.trim().length > 0 &&
    body.trim().length > 0 &&
    (scope === 'all' || (scope === 'ecosystem' && !!ecosystemId) || (scope === 'users' && selectedUserIds.length > 0));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Send Operator Notification</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="msg-scope">Target audience</Label>
              <select
                id="msg-scope"
                className={selectClass}
                value={scope}
                onChange={e => setScope(e.target.value as 'ecosystem' | 'users' | 'all')}
              >
                <option value="ecosystem">Specific ecosystem</option>
                <option value="users">Selected individual members</option>
                <option value="all">Broadcast to all active members on node</option>
              </select>
            </div>
            {scope === 'ecosystem' && (
              <div className="space-y-2">
                <Label htmlFor="msg-eco">Ecosystem</Label>
                <select
                  id="msg-eco"
                  className={selectClass}
                  value={ecosystemId}
                  onChange={e => setEcosystemId(e.target.value)}
                >
                  <option value="">Choose an ecosystem</option>
                  {organizations.map(org => (
                    <option key={org.id} value={org.id}>{org.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={sendInApp} onChange={e => setSendInApp(e.target.checked)} />
              In-app NEOS inbox notification
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={sendEmail} onChange={e => setSendEmail(e.target.checked)} />
              Email via Resend (for members with an email contact)
            </label>
          </div>

          {scope === 'users' && (
            <p className="text-xs text-muted-foreground">
              Selected {selectedUserIds.length} member(s) from the Contact Directory below.
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="msg-subject">Subject</Label>
            <Input
              id="msg-subject"
              value={subject}
              onChange={e => setSubject(e.target.value)}
              placeholder="e.g. Draft agreements ready for manual review on NEOS"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="msg-body">Message</Label>
            <Textarea
              id="msg-body"
              rows={5}
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="Write your announcement or action item..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="msg-link">Optional link URL</Label>
            <Input
              id="msg-link"
              value={linkUrl}
              onChange={e => setLinkUrl(e.target.value)}
              placeholder="https://neos.primusneo.com/dashboard"
            />
          </div>

          <Button
            disabled={!canSend || sendMessage.isPending}
            onClick={() =>
              sendMessage.mutate({
                scope,
                ecosystem_id: scope === 'ecosystem' ? ecosystemId : undefined,
                user_ids: scope === 'users' ? selectedUserIds : undefined,
                channels,
                subject: subject.trim(),
                body: body.trim(),
                link_url: linkUrl.trim() || undefined,
              })
            }
          >
            {sendMessage.isPending ? 'Sending…' : 'Send notification'}
          </Button>

          {sendMessage.error && (
            <p role="alert" className="text-sm text-destructive">{apiErrorMessage(sendMessage.error)}</p>
          )}

          {messageResult && (
            <div role="status" className="border border-border p-3 text-sm space-y-1">
              <p className="font-bold">Notification sent ({messageResult.recipient_count} recipient(s))</p>
              <p>
                In-app delivered: {messageResult.in_app_sent} · Email sent: {messageResult.email_sent} · Skipped (no email): {messageResult.email_skipped_no_contact} · Email failed: {messageResult.email_failed}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Member Contact Directory (Email &amp; Phone)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="contact-org">Filter by ecosystem</Label>
              <select
                id="contact-org"
                className={selectClass}
                value={contactOrg}
                onChange={e => setContactOrg(e.target.value)}
              >
                <option value="">All organizations</option>
                {organizations.map(org => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact-search">Search members</Label>
              <Input
                id="contact-search"
                value={contactSearch}
                onChange={e => setContactSearch(e.target.value)}
                placeholder="Name or username"
              />
            </div>
          </div>

          {contacts.error && (
            <p role="alert" className="text-sm text-destructive">{apiErrorMessage(contacts.error)}</p>
          )}
          {contacts.isLoading && <p role="status">Loading contacts…</p>}

          <div className="space-y-2">
            {contacts.data?.items.map(row => (
              <div key={row.user_id} className="border border-border p-3 flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-1 text-sm">
                  <div className="flex items-center gap-2">
                    {scope === 'users' && (
                      <input
                        type="checkbox"
                        checked={selectedUserIds.includes(row.user_id)}
                        onChange={() => toggleUser(row.user_id)}
                      />
                    )}
                    <strong>{row.display_name}</strong>
                    {row.username && <span className="text-muted-foreground">(@{row.username})</span>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Email: {row.email || '—'} · Phone/SMS: {row.sms || '—'}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingUser(row);
                    setContactChannel('email');
                    setContactDest(row.email || '');
                  }}
                >
                  Edit contact
                </Button>
              </div>
            ))}
          </div>

          {editingUser && (
            <div className="border-2 border-foreground p-4 space-y-3">
              <p className="font-bold text-sm">Update contact for {editingUser.display_name}</p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="edit-channel">Channel</Label>
                  <select
                    id="edit-channel"
                    className={selectClass}
                    value={contactChannel}
                    onChange={e => {
                      const next = e.target.value as 'email' | 'sms';
                      setContactChannel(next);
                      setContactDest(next === 'email' ? editingUser.email || '' : editingUser.sms || '');
                    }}
                  >
                    <option value="email">Email</option>
                    <option value="sms">Phone / SMS</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-dest">Destination</Label>
                  <Input
                    id="edit-dest"
                    value={contactDest}
                    onChange={e => setContactDest(e.target.value)}
                    placeholder={contactChannel === 'email' ? 'name@example.com' : '+15551234567'}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  disabled={!contactDest.trim() || saveContact.isPending}
                  onClick={() =>
                    saveContact.mutate({
                      user_id: editingUser.user_id,
                      channel: contactChannel,
                      destination: contactDest.trim(),
                    })
                  }
                >
                  {saveContact.isPending ? 'Saving…' : 'Save contact'}
                </Button>
                <Button variant="ghost" onClick={() => setEditingUser(null)}>Cancel</Button>
              </div>
              {saveContact.error && (
                <p role="alert" className="text-sm text-destructive">{apiErrorMessage(saveContact.error)}</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
