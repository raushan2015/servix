// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetDiagResult, NetDiagTool, NetInterface } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { StatusDot } from '../../../components/status-dot';
import { useRunNetworkDiagnostic } from '../../api/actions/use-run-network-diagnostic';
import { t } from '@/lib/i18n';

const TITLE: Record<NetDiagTool, string> = { get ping() { return t('Ping'); }, get traceroute() { return t('Traceroute'); }, get dns() { return t('DNS Lookup'); }, get port() { return t('Port Test'); }, get interface() { return t('Interface Test'); }, get speed() { return t('Speed Test'); } };
const HINT: Record<NetDiagTool, string> = {
  get ping() { return t('Four ICMP echo requests from the server.'); },
  get traceroute() { return t('Each router between the server and the target.'); },
  get dns() { return t('A, AAAA, CNAME, MX, NS and TXT records, and what the server itself resolves.'); },
  get port() { return t('A TCP connection from the server to host:port.'); },
  get interface() { return t('Link, addresses, errors and a ping of the gateway through this interface.'); },
  get speed() { return t('Downloads 50 MB and uploads 10 MB (speed.cloudflare.com) from the server.'); },
};

/** Run one diagnostic from the server and show its output. Targets start from the server's own data. */
export function DiagnosticDialog({ tool, defaultTarget, interfaces, onClose }: { tool: NetDiagTool; defaultTarget: string; interfaces: NetInterface[]; onClose: () => void }) {
  const run = useRunNetworkDiagnostic();
  const [target, setTarget] = useState(defaultTarget);
  const [port, setPort] = useState('');
  const [result, setResult] = useState<NetDiagResult | null>(null);
  const [error, setError] = useState<string>();
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setResult(null);
    try {
      const input = tool === 'speed' ? { tool } : tool === 'port' ? { tool, target: target.trim(), port: Number(port) } : { tool, target: target.trim() };
      setResult(await run.mutateAsync(input as Parameters<typeof run.mutateAsync>[0]));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  const ready = tool === 'speed' || (target.trim() && (tool !== 'port' || Number(port) > 0));
  return (
    <Dialog
      title={TITLE[tool]}
      subtitle={HINT[tool]}
      width="44rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Close')}
          </Button>
          <Button type="submit" form="net-diag" variant="solid" disabled={run.isPending || !ready} className="h-[2.3rem] px-[1.2rem]">
            {run.isPending ? t('Running…') : result ? t('Run again') : t('Run')}
          </Button>
        </>
      }
    >
      <form id="net-diag" onSubmit={go} className="space-y-[0.8rem]">
        {tool === 'interface' ? (
          <Field label={t('Interface')}>
            <SelectInput value={target} onChange={(e) => setTarget(e.target.value)}>
              {interfaces.map((i) => (
                <option key={i.name} value={i.name}>
                  {i.name} ({i.typeLabel})
                </option>
              ))}
            </SelectInput>
          </Field>
        ) : tool !== 'speed' ? (
          <div className="flex gap-[0.6rem]">
            <div className="min-w-0 flex-1">
              <Field label={t('Host name or IP address')}>
                <TextInput data-autofocus value={target} onChange={(e) => setTarget(e.target.value)} placeholder={t('Host name or IP address')} />
              </Field>
            </div>
            {tool === 'port' && (
              <div className="w-[7rem]">
                <Field label={t('Port')}>
                  <TextInput value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} placeholder="443" />
                </Field>
              </div>
            )}
          </div>
        ) : null}
        {error && <p className="text-[0.78rem] text-red">{error}</p>}
        {result && (
          <div className="space-y-[0.5rem]">
            <StatusDot tone={result.ok ? 'green' : 'red'}>{result.summary}</StatusDot>
            {result.output && <pre className="max-h-[18rem] overflow-auto rounded-[0.4rem] border border-line bg-[#040d1d] p-[0.7rem] font-mono text-[0.72rem] leading-[1.1rem] whitespace-pre text-ink">{result.output}</pre>}
          </div>
        )}
      </form>
    </Dialog>
  );
}
