import { keys } from '@/lib/query-keys';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { Link, useRoute, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AITextarea } from '@/components/ui/ai-textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LoadingState } from '@/components/governance/shared/LoadingState';
import { FieldError } from '@/components/FieldError';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { useEcosystemDetail, useCreateEcosystem, useUpdateEcosystem } from '@/hooks/use-governance';
import { useRequiredFields } from '@/hooks/use-required-fields';
import { EcosystemAdmins } from '@/components/governance/EcosystemAdmins';
import { useToast } from '@/hooks/use-toast';
import { ECOSYSTEM_LAUNCH_TEMPLATES, type EcosystemLaunchTemplate } from '@/lib/ecosystem-invite';
import { ECOSYSTEM_STATUS_OPTIONS, ECOSYSTEM_VISIBILITY_OPTIONS } from '@/lib/ecosystem-vocab';
import { ArrowLeft } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api-error-message';

export default function EcosystemForm() {
  const [, editParams] = useRoute('/ecosystems/:id/edit');
  const editId = editParams?.id;
  const isEdit = !!editId;

  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { refreshSession } = useAuth();
  const { selectEcosystem } = useEcosystem();
  const { data: existing, isLoading: loadingExisting } = useEcosystemDetail(editId ?? '');
  const createMutation = useCreateEcosystem();
  const updateMutation = useUpdateEcosystem(editId ?? '');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ecoLocation, setEcoLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [foundedDate, setFoundedDate] = useState('');
  const [status, setStatus] = useState('forming');
  const [visibility, setVisibility] = useState('public');
  const [tags, setTags] = useState('');
  const [governanceSummary, setGovernanceSummary] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [uafAgreement, setUafAgreement] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const fields = useRequiredFields({ name: 'Name is required' });

  const agreements = useQuery({
    queryKey: [...keys.ecosystems.detail(editId), 'uaf-options'],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: string; title: string; type: string; version?: string }> }>(
        `/api/v1/agreements?ecosystem_id=${editId}&status=active&per_page=100`,
      ),
    enabled: !!editId,
  });

  useEffect(() => {
    if (existing && isEdit) {
      setName(existing.name || '');
      setDescription(existing.description || '');
      setEcoLocation(existing.location || '');
      setWebsite(existing.website || '');
      setFoundedDate(existing.founded_date || '');
      setStatus(existing.status || 'forming');
      setVisibility(existing.visibility || 'public');
      setTags(existing.tags?.join(', ') || '');
      setGovernanceSummary(existing.governance_summary || '');
      setContactEmail(existing.contact_email || '');
      setUafAgreement((existing as unknown as { uaf_agreement_id?: string }).uaf_agreement_id || '');
    }
  }, [existing, isEdit]);

  if (isEdit && loadingExisting) return <LoadingState message="Loading ecosystem..." />;

  const parseCommaSeparated = (value: string): string[] =>
    value.split(',').map((s) => s.trim()).filter(Boolean);

  const applyTemplate = (template: EcosystemLaunchTemplate) => {
    setSelectedTemplateId(template.id);
    setTags(template.tags);
    setGovernanceSummary(template.governanceSummary);
    setVisibility(template.defaultVisibility);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fields.validate({ name })) return;

    const payload: Record<string, any> = {
      name: name.trim(),
      description: description || null,
      location: ecoLocation || null,
      website: website || null,
      founded_date: foundedDate || null,
      visibility,
      tags: parseCommaSeparated(tags),
      governance_summary: governanceSummary || null,
      contact_email: contactEmail || null,
      ...(isEdit ? { status, uaf_agreement_id: uafAgreement || null } : {}),
    };

    try {
      if (isEdit) {
        const result = await updateMutation.mutateAsync(payload);
        toast({ title: 'Ecosystem updated', description: 'Ecosystem has been saved successfully.' });
        navigate(`/ecosystems/${result.id}`);
      } else {
        const result = await createMutation.mutateAsync(payload);
        await refreshSession();
        selectEcosystem(result.id);
        toast({ title: 'Ecosystem created', description: 'Your ecosystem is live. Share your invite link to bring members in.' });
        navigate(`/ecosystems/${result.id}?created=1`);
      }
    } catch {
      // Error handled by mutation state
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;
  const mutationError = createMutation.error || updateMutation.error;
  const uafAgreements = agreements.data?.items.filter((agreement) => agreement.type === 'uaf') ?? [];

  return (
    <div className="space-y-6 max-w-2xl">
      <Button asChild variant="ghost" size="sm">
        <Link href={isEdit ? `/ecosystems/${editId}` : '/ecosystems'}>
          <ArrowLeft className="h-4 w-4 mr-1" aria-hidden="true" />
          {isEdit ? 'Back to Ecosystem' : 'Back to Ecosystems'}
        </Link>
      </Button>

      <div className="space-y-1">
        <h1 className="text-3xl font-bold">{isEdit ? 'Edit Ecosystem' : 'Create your ecosystem'}</h1>
        {!isEdit && (
          <p className="text-sm text-muted-foreground">
            Set up your community space, initial governance domain, and invite link.
          </p>
        )}
      </div>

      {isEdit && editId && <EcosystemAdmins ecosystemId={editId} />}

      {!isEdit && (
        <section
          aria-labelledby="quick-start-templates-title"
          className="space-y-3 border-2 border-strong-border bg-card p-5"
        >
          <h2
            id="quick-start-templates-title"
            className="text-xs font-extrabold uppercase tracking-[0.14em] text-muted-foreground"
          >
            Quick-start templates
          </h2>
          <div className="flex flex-wrap gap-2">
            {ECOSYSTEM_LAUNCH_TEMPLATES.map((template) => {
              const active = selectedTemplateId === template.id;
              return (
                <Button
                  key={template.id}
                  type="button"
                  variant={active ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={active}
                  data-testid={`template-${template.id}`}
                  onClick={() => applyTemplate(template)}
                >
                  {template.label}
                </Button>
              );
            })}
          </div>
        </section>
      )}

      {isEdit && (
        <section className="space-y-3 border-2 border-strong-border bg-card p-6">
          <div className="space-y-1">
            <Label htmlFor="ecosystem-uaf" className="text-sm font-bold">
              Current ratified UAF
            </Label>
            <p className="text-sm text-muted-foreground">
              Choose the active UAF agreement governing this ecosystem. Matching profiles must cite this exact source and its version; selecting it does not consent on anyone's behalf.
            </p>
          </div>
          <select
            id="ecosystem-uaf"
            className="flex min-h-11 w-full rounded-[2px] border-2 border-control-border bg-background px-3 py-2 text-sm font-semibold text-foreground transition-colors focus-visible:border-foreground"
            value={uafAgreement}
            onChange={(event) => setUafAgreement(event.target.value)}
          >
            <option value="">No UAF selected</option>
            {uafAgreements.map((agreement) => (
              <option key={agreement.id} value={agreement.id}>
                {agreement.title} · v{agreement.version || 'current'}
              </option>
            ))}
          </select>
          {agreements.error && (
            <p role="alert" className="text-sm text-destructive">
              {apiErrorMessage(agreements.error)}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            If none is listed, create and ratify this ecosystem's UAF first, then return here.
          </p>
        </section>
      )}

      {mutationError && (
        <div role="alert" className="rounded-none border-2 border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {apiErrorMessage(mutationError)}
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  fields.settle('name', e.target.value);
                }}
                placeholder="Ecosystem name"
                {...fields.field('name')}
              />
              <FieldError {...fields.error('name')} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <AITextarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the ecosystem..."
                rows={4}
                fieldLabel="Description"
                fieldContext="A description of a governance ecosystem - a community or organization using decentralized governance"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="location">Location</Label>
                <Input
                  id="location"
                  value={ecoLocation}
                  onChange={(e) => setEcoLocation(e.target.value)}
                  placeholder="Location"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="website">Website</Label>
                <Input
                  id="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className={isEdit ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'space-y-4'}>
              {isEdit && (
                <div className="space-y-2">
                  <Label htmlFor="status">Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger id="status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ECOSYSTEM_STATUS_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="visibility">Visibility</Label>
                <Select value={visibility} onValueChange={setVisibility}>
                  <SelectTrigger id="visibility">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ECOSYSTEM_VISIBILITY_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="founded_date">Founded Date</Label>
                <Input
                  id="founded_date"
                  type="date"
                  value={foundedDate}
                  onChange={(e) => setFoundedDate(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact_email">Contact Email</Label>
                <Input
                  id="contact_email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="contact@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tags">Tags</Label>
              <Input
                id="tags"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Comma-separated tags"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="governance_summary">Governance Summary</Label>
              <AITextarea
                id="governance_summary"
                value={governanceSummary}
                onChange={(e) => setGovernanceSummary(e.target.value)}
                placeholder="Summary of governance structure..."
                rows={4}
                fieldLabel="Governance Summary"
                fieldContext="A summary of the governance structure, decision-making processes, and organizational framework"
              />
            </div>

            <div className="flex gap-3 pt-4">
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : (isEdit ? 'Update Ecosystem' : 'Create Ecosystem')}
              </Button>
              <Button asChild variant="outline">
                <Link href={isEdit ? `/ecosystems/${editId}` : '/ecosystems'}>Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
