import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { getAIProviderConfig } from '../../src/core/aiProvider';
import { runMonthlyAudit } from '../../src/core/monthlyAudit';
import { AuditFindingState, AuditRecord, auditsRepository, getAllAudits } from '../../src/db/launchRepositories';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { MotionItem } from '../../src/ui/MotionItem';

type Finding = { id: string; type: string; text: string; severity: 'high' | 'medium' | 'low' };
type Filter = 'open' | 'resolved';

function findingsFor(audit: AuditRecord): Finding[] {
  return [
    ...audit.contradictions.map((text, index) => ({ id: `${audit.id}:c_${index}`, type: 'Contradiction', text, severity: 'high' as const })),
    ...audit.risks.map((text, index) => ({ id: `${audit.id}:r_${index}`, type: 'Risk', text, severity: 'medium' as const })),
    ...audit.recommendations.map((text, index) => ({ id: `${audit.id}:rec_${index}`, type: 'Recommendation', text, severity: 'low' as const })),
  ];
}

export default function AuditsScreen() {
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('open');
  const [findingToIgnore, setFindingToIgnore] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nextAudits, ai] = await Promise.all([getAllAudits(), getAIProviderConfig()]);
      setAudits(nextAudits.reverse());
      setAiConfigured(ai.configured);
    } catch {
      setError('Could not load audits.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const latest = audits[0];
  const findings = latest ? findingsFor(latest) : [];
  const visible = findings.filter(finding =>
    filter === 'resolved'
      ? latest?.findingStates?.[finding.id]?.status === 'ignored'
      : latest?.findingStates?.[finding.id]?.status !== 'ignored',
  );

  async function runAudit() {
    if (generating) return;
    setGenerating(true);
    setError(null);
    try {
      const audit = await runMonthlyAudit();
      await auditsRepository.create(audit);
      setAudits(current => [audit, ...current]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not run the audit.');
    } finally {
      setGenerating(false);
    }
  }

  async function setFindingState(finding: Finding, state: AuditFindingState) {
    if (!latest) return;
    const updated = {
      ...latest,
      findingStates: { ...latest.findingStates, [finding.id]: state },
    };
    try {
      await auditsRepository.update(updated);
      setAudits(current => current.map(audit => audit.id === updated.id ? updated : audit));
      setFindingToIgnore(null);
    } catch {
      setError('Could not update this finding. Please try again.');
    }
  }

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 16 }}>Audits.</Text>
      {latest ? (
        <View style={{ padding: 14, marginBottom: 16, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Latest 30-day audit</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 5 }}>
            {latest.period.start.slice(0, 10)} — {latest.period.end.slice(0, 10)} · {latest.supportingEvidenceIds.length} cited records
          </Text>
          {latest.wins.length ? <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', lineHeight: 21, marginTop: 12 }}>{latest.wins[0]}</Text> : null}
        </View>
      ) : null}
      {loading ? <View style={{ height: 72, borderRadius: 18, backgroundColor: COLORS.surface, marginBottom: 12 }} /> : null}
      {error ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, fontFamily: 'Geist_400Regular', marginBottom: 12 }}>{error}</Text> : null}
      {!aiConfigured ? (
        <Button label="Configure AI in Settings" onPress={() => router.push('/(tabs)/settings')} disabled={loading} />
      ) : (
        <Button label={generating ? 'Reviewing your activity…' : 'Run a 30-day audit'} onPress={() => void runAudit()} disabled={loading || generating} />
      )}
      {!loading && !latest ? (
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 12, lineHeight: 21 }}>
          Audits review your recent activity using an AI provider you configure in Settings.
        </Text>
      ) : null}
      {latest ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 20, marginBottom: 12 }}>
            {(['open', 'resolved'] as const).map(item => (
              <Pressable key={item} accessibilityLabel={`${item} findings`} accessibilityState={{ selected: filter === item }} onPress={() => setFilter(item)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: filter === item ? COLORS.cream : COLORS.surface2 }}>
                <Text style={{ color: filter === item ? COLORS.ink : COLORS.text, fontFamily: 'Geist_400Regular', textTransform: 'capitalize' }}>{item}</Text>
              </Pressable>
            ))}
          </View>
          {visible.length === 0 ? (
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 8 }}>
              {filter === 'resolved' ? 'Ignored findings will appear here.' : 'No open findings in the latest audit.'}
            </Text>
          ) : visible.map((finding, index) => {
            const resolved = latest.findingStates?.[finding.id]?.status === 'ignored';
            const color = finding.severity === 'high' ? COLORS.accent : finding.severity === 'medium' ? COLORS.text : COLORS.muted;
            return (
              <MotionItem key={finding.id} index={index} style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, borderLeftWidth: 4, borderLeftColor: color, backgroundColor: COLORS.surface, padding: 14, marginBottom: 10 }}>
                <Text style={{ color, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>{finding.severity} · {finding.type}</Text>
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', lineHeight: 21, marginTop: 6 }}>{finding.text}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {resolved
                    ? <Button label="Restore finding" secondary style={{ flex: 1 }} onPress={() => void setFindingState(finding, { status: 'open', updatedAt: new Date().toISOString() })} />
                    : <Button label={findingToIgnore === finding.id ? 'Choose reason' : 'Ignore finding'} secondary style={{ flex: 1 }} onPress={() => setFindingToIgnore(current => current === finding.id ? null : finding.id)} />}
                </View>
                {!resolved && findingToIgnore === finding.id ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    {['Not a problem', 'Already handled', 'Remind me later'].map(reason => (
                      <Pressable key={reason} accessibilityLabel={`Ignore because ${reason}`} hitSlop={2} onPress={() => void setFindingState(finding, { status: 'ignored', reason, updatedAt: new Date().toISOString() })} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}>
                        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 12 }}>{reason}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </MotionItem>
            );
          })}
        </>
      ) : null}
    </Screen>
  );
}
