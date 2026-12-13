import { useEffect, useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Text, View, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loadReview, pullReference, type Review } from '@core/services/mcp/review';
import { diffRows } from '@core/utils/pullDiff';
import { loadMobilePrefs } from '../services/storage/mobilePrefs';

export default function Canvas() {
  const router = useRouter();
  const { url, revision } = useLocalSearchParams<{ url: string; revision: string }>();
  const [data, setData] = useState<Review>();
  const [error, setError] = useState('');
  const [index, select] = useState(0);
  const [version, refresh] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    void loadMobilePrefs()
      .then(async (prefs) => {
        const ref = pullReference(url || '');
        if (!ref || ref === 'missing') throw new Error();
        const agent = prefs.agents.find((a) => a.id === prefs.selectedAgentId) ?? prefs.agents[0];
        const review = await loadReview(ref, { ...prefs, agent }, ctrl.signal);
        if (!ctrl.signal.aborted) {
          setData(review);
          select(0);
          setError('');
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('Unable to load PR. Check GitHub access.');
      });
    return () => ctrl.abort();
  }, [url, version]);
  const file = data?.files[index];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#0b1221', padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: '#93c5fd', paddingVertical: 12 }}>‹ Chat</Text>
        </Pressable>
        <Pressable onPress={() => refresh((v) => v + 1)}>
          <Text style={{ color: '#93c5fd', paddingVertical: 12 }}>Refresh</Text>
        </Pressable>
      </View>
      {!!error && <Text style={{ color: '#fda4af' }}>{error}</Text>}
      {!error && !data && <Text style={{ color: 'white' }}>Loading diff…</Text>}
      {data && (
        <>
          <Text style={{ color: 'white', fontWeight: '600' }}>
            {data.html_url.slice(19)} · {data.head} → {data.base}
          </Text>
          {!data.sha.startsWith(revision) && (
            <Text style={{ color: '#fcd34d' }}>Updated since the chat answer. Showing latest revision.</Text>
          )}
          {data.truncated && (
            <Text style={{ color: '#fcd34d' }}>Partial diff · See GitHub for all changes</Text>
          )}
          <ScrollView style={{ maxHeight: 170 }}>
            {data.files.map((f, i) => (
              <Pressable key={i} onPress={() => select(i)}>
                <Text style={{ color: i === index ? '#93c5fd' : 'white', paddingVertical: 10 }}>
                  {f.filename} +{f.additions} −{f.deletions}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {file && (
            <>
              <Text style={{ color: 'white' }}>
                {file.status} · {file.filename}
                {file.truncated && ' · Truncated'}
              </Text>
              <ScrollView key={index}>
                <ScrollView horizontal>
                  <View>
                    {diffRows(file).map((line, i) => (
                      <Text
                        selectable
                        key={i}
                        style={{
                          fontFamily: 'monospace',
                          fontSize: 12,
                          color: line.startsWith('+')
                            ? '#86efac'
                            : line.startsWith('-')
                              ? '#fda4af'
                              : '#e2e8f0',
                        }}
                      >
                        {line}
                      </Text>
                    ))}
                  </View>
                </ScrollView>
              </ScrollView>
            </>
          )}
        </>
      )}
    </SafeAreaView>
  );
}
