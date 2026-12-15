// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Check, Cpu, Globe, HardDrive, Plus, ShieldAlert, Sliders, Trash2 } from 'lucide-react-native';
import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { TextField } from '@/components/text-field';
import { ApiError } from '@/lib/api';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useCreateContainer } from '../api/actions/use-docker-manage';
import {
  useDockerCreateOptions,
  useDockerImages,
  useDockerNetworks,
  useDockerVolumes,
} from '../api/queries';

const QUICK_TEMPLATES = [
  {
    key: 'nextcloud',
    name: 'Nextcloud',
    category: tk('Cloud Storage'),
    image: 'nextcloud',
    tag: 'latest',
    port: '8080:80',
    color: '#0082c9',
  },
  {
    key: 'immich',
    name: 'Immich',
    category: tk('Photo Backup'),
    image: 'ghcr.io/immich-app/immich-server',
    tag: 'latest',
    port: '2283:2283',
    color: '#ec4899',
  },
  {
    key: 'n8n',
    name: 'n8n',
    category: tk('Automation'),
    image: 'n8nio/n8n',
    tag: 'latest',
    port: '5678:5678',
    color: '#ff6d5a',
  },
  {
    key: 'jellyfin',
    name: 'Jellyfin',
    category: tk('Media Server'),
    image: 'jellyfin/jellyfin',
    tag: 'latest',
    port: '8096:8096',
    color: '#a855f7',
  },
  {
    key: 'plex',
    name: 'Plex',
    category: tk('Media Server'),
    image: 'lscr.io/linuxserver/plex',
    tag: 'latest',
    port: '32400:32400',
    color: '#f59e0b',
  },
  {
    key: 'homeassistant',
    name: 'Home Assistant',
    category: tk('Smart Home'),
    image: 'ghcr.io/home-assistant/home-assistant',
    tag: 'stable',
    port: '8123:8123',
    color: '#0ea5e9',
  },
] as const;

const STEPS = [
  { num: 1, label: tk('Image') },
  { num: 2, label: tk('Config') },
  { num: 3, label: tk('Net & Vol') },
  { num: 4, label: tk('Advanced') },
  { num: 5, label: tk('Review') },
] as const;

const COMMON_CAPS = [
  'NET_ADMIN',
  'NET_RAW',
  'SYS_ADMIN',
  'SYS_PTRACE',
  'SYS_NICE',
  'SYS_TIME',
  'IPC_LOCK',
  'MKNOD',
] as const;

type StepNum = 1 | 2 | 3 | 4 | 5;

interface EnvRow {
  id: string;
  key: string;
  value: string;
}

interface VolumeRow {
  id: string;
  source: string;
  target: string;
  readOnly: boolean;
}

interface PortRow {
  id: string;
  mapping: string;
}

let rowSeq = 1;
const nextRowId = () => `r${rowSeq++}`;

export interface CreateContainerSheetProps {
  visible: boolean;
  serverId: string;
  onClose: () => void;
  onCreated?: (containerName: string) => void;
}

function resolveFullImage(rawImage: string, rawTag: string): string {
  const image = rawImage.trim();
  const tag = rawTag.trim();
  if (!image) return '';
  if (image.includes('@')) return image;
  const lastSlash = image.lastIndexOf('/');
  const lastColon = image.lastIndexOf(':');
  if (lastColon > lastSlash) return image;
  return tag ? `${image}:${tag}` : image;
}

function splitLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function CreateContainerSheet({
  visible,
  serverId,
  onClose,
  onCreated,
}: CreateContainerSheetProps) {
  const createMutation = useCreateContainer(serverId);
  const imagesQuery = useDockerImages(serverId, visible);
  const networksQuery = useDockerNetworks(serverId, visible);
  const volumesQuery = useDockerVolumes(serverId, visible);
  const hostOptionsQuery = useDockerCreateOptions(serverId, visible);

  const [step, setStep] = useState<StepNum>(1);
  const [sourceMode, setSourceMode] = useState<'registry' | 'local'>('registry');
  const [imageName, setImageName] = useState('nginx');
  const [tag, setTag] = useState('alpine');
  const [containerName, setContainerName] = useState('my-app');
  const [restartPolicy, setRestartPolicy] = useState<
    'unless-stopped' | 'always' | 'on-failure' | 'no'
  >('unless-stopped');
  const [command, setCommand] = useState('');
  const [webUi, setWebUi] = useState('');
  const [memoryMb, setMemoryMb] = useState('');
  const [cpus, setCpus] = useState('');
  const [envRows, setEnvRows] = useState<EnvRow[]>([{ id: nextRowId(), key: 'TZ', value: 'UTC' }]);
  const [portRows, setPortRows] = useState<PortRow[]>([{ id: nextRowId(), mapping: '8080:80' }]);
  const [volumeRows, setVolumeRows] = useState<VolumeRow[]>([]);
  const [networkMode, setNetworkMode] = useState('bridge');

  // Advanced: GPU & Devices
  const [gpu, setGpu] = useState('');
  const [selectedDevices, setSelectedDevices] = useState<string[]>([]);
  const [otherDevices, setOtherDevices] = useState('');

  // Advanced: Privileges & Capabilities
  const [privileged, setPrivileged] = useState(false);
  const [selectedCaps, setSelectedCaps] = useState<string[]>([]);
  const [otherCaps, setOtherCaps] = useState('');

  // Advanced: More Settings
  const [hostname, setHostname] = useState('');
  const [user, setUser] = useState('');
  const [workdir, setWorkdir] = useState('');
  const [shmMb, setShmMb] = useState('');
  const [extraHosts, setExtraHosts] = useState('');
  const [labels, setLabels] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);

  const fullImage = resolveFullImage(imageName, tag);
  const host = hostOptionsQuery.data;
  const customNetworks = (networksQuery.data ?? []).filter(
    (n) => n.name !== 'bridge' && n.name !== 'host' && n.name !== 'none',
  );
  const existingVolumes = volumesQuery.data ?? [];

  const handleClose = () => {
    setSubmitError(null);
    onClose();
  };

  const handleSelectTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setImageName(tpl.image);
    setTag(tpl.tag);
    setContainerName(tpl.key);
    setPortRows([{ id: nextRowId(), mapping: tpl.port }]);
    setSubmitError(null);
  };

  const handleSelectLocalImage = (ref: string) => {
    const lastSlash = ref.lastIndexOf('/');
    const lastColon = ref.lastIndexOf(':');
    if (lastColon > lastSlash) {
      const repo = ref.slice(0, lastColon);
      const imgTag = ref.slice(lastColon + 1);
      setImageName(repo);
      setTag(imgTag);
      const base = repo.split('/').pop() ?? repo;
      setContainerName(base.replace(/[^a-zA-Z0-9_.-]/g, '-') || 'app-container');
    } else {
      setImageName(ref);
      setTag('');
    }
    setSubmitError(null);
  };

  const toggleDevice = (devPath: string) => {
    setSelectedDevices((prev) =>
      prev.includes(devPath) ? prev.filter((d) => d !== devPath) : [...prev, devPath],
    );
  };

  const toggleCap = (cap: string) => {
    setSelectedCaps((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap],
    );
  };

  const resolvedPorts = portRows
    .flatMap((r) => r.mapping.split(/[,\n]/))
    .map((s) => s.trim())
    .filter(Boolean);

  const resolvedVolumes = volumeRows
    .map((r) => {
      const src = r.source.trim();
      const dst = r.target.trim();
      if (!src || !dst) return '';
      return r.readOnly ? `${src}:${dst}:ro` : `${src}:${dst}`;
    })
    .filter(Boolean);

  const resolvedEnv = envRows
    .map((r) => {
      const k = r.key.trim();
      if (!k) return '';
      return `${k}=${r.value}`;
    })
    .filter(Boolean);

  const resolvedDevices = [...selectedDevices, ...splitLines(otherDevices)];
  const resolvedCaps = [
    ...new Set([
      ...selectedCaps,
      ...otherCaps
        .split(/[\s,]+/)
        .map((c) => c.trim().toUpperCase().replace(/^CAP_/, ''))
        .filter(Boolean),
    ]),
  ];
  const resolvedExtraHosts = splitLines(extraHosts);
  const resolvedLabels = splitLines(labels);

  const handleCreate = () => {
    setSubmitError(null);
    const trimmedName = containerName.trim() || 'app-container';
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/.test(trimmedName)) {
      setSubmitError(
        t('Container name must start with a letter or digit and use only letters, digits, . _ -'),
      );
      return;
    }
    if (!fullImage) {
      setSubmitError(t('Enter an image name (for example, nginx:alpine).'));
      return;
    }

    const parsedMem = memoryMb.trim() ? Number(memoryMb.trim()) : undefined;
    if (parsedMem !== undefined && (!Number.isInteger(parsedMem) || parsedMem < 6)) {
      setSubmitError(t('Memory limit must be an integer of at least 6 MB.'));
      return;
    }

    const parsedCpus = cpus.trim() ? Number(cpus.trim()) : undefined;
    if (parsedCpus !== undefined && (!Number.isFinite(parsedCpus) || parsedCpus < 0.01)) {
      setSubmitError(t('CPU limit must be a positive number (for example, 0.5 or 2).'));
      return;
    }

    const parsedShm = shmMb.trim() ? Number(shmMb.trim()) : undefined;
    if (parsedShm !== undefined && (!Number.isInteger(parsedShm) || parsedShm < 1)) {
      setSubmitError(t('Shared memory (/dev/shm) must be an integer of at least 1 MB.'));
      return;
    }

    const gpuMode =
      gpu === 'dri' ? ('dri' as const) : gpu.startsWith('nvidia') ? ('nvidia' as const) : undefined;
    const nvidiaIds = gpu.startsWith('nvidia:') ? gpu.slice('nvidia:'.length).split(',') : undefined;

    createMutation.mutate(
      {
        name: trimmedName,
        image: fullImage,
        ports: resolvedPorts,
        volumes: resolvedVolumes,
        env: resolvedEnv,
        restart: restartPolicy,
        network: networkMode === 'bridge' ? undefined : networkMode,
        command: command.trim() || undefined,
        memoryMb: parsedMem,
        cpus: parsedCpus,
        webUi: webUi.trim() || undefined,
        gpu: gpuMode,
        nvidiaIds,
        devices: resolvedDevices.length > 0 ? resolvedDevices : undefined,
        privileged: privileged || undefined,
        capAdd: !privileged && resolvedCaps.length > 0 ? resolvedCaps : undefined,
        hostname: hostname.trim() || undefined,
        user: user.trim() || undefined,
        workdir: workdir.trim() || undefined,
        shmMb: parsedShm,
        extraHosts: resolvedExtraHosts.length > 0 ? resolvedExtraHosts : undefined,
        labels: resolvedLabels.length > 0 ? resolvedLabels : undefined,
      },
      {
        onSuccess: () => {
          setSubmitError(null);
          setStep(1);
          onCreated?.(trimmedName);
          onClose();
        },
        onError: (err) => {
          const msg =
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : t('Failed to create container.');
          setSubmitError(msg);
        },
      },
    );
  };

  const localImageTags = (imagesQuery.data ?? [])
    .map((img) => (img.tag ? `${img.repository}:${img.tag}` : img.repository))
    .filter((ref) => ref && ref !== '<none>:<none>' && !ref.startsWith('<none>'));

  const driDrivers = [...new Set((host?.dri ?? []).map((d) => d.driver).filter(Boolean))].join(', ');
  const nvidia = host?.nvidia;

  const gpuSummary =
    gpu === 'dri'
      ? '/dev/dri'
      : gpu === 'nvidia'
        ? t('NVIDIA — all GPUs')
        : gpu.startsWith('nvidia:')
          ? t('NVIDIA GPU {id}', { id: gpu.slice('nvidia:'.length) })
          : t('None');

  return (
    <Sheet
      fullScreen
      visible={visible}
      onClose={handleClose}
      title={t('Create Container')}
      subtitle={t("The image is pulled automatically if the server doesn't have it yet.")}
      testID="create-container-modal"
      footer={
        <>
          <Button
            label={step === 1 ? t('Cancel') : t('Back')}
            variant="secondary"
            onPress={() => {
              setSubmitError(null);
              if (step === 1) handleClose();
              else setStep((prev) => (prev - 1) as StepNum);
            }}
          />
          {step < 5 ? (
            <Button
              label={t('Next →')}
              onPress={() => {
                setSubmitError(null);
                setStep((prev) => (prev + 1) as StepNum);
              }}
            />
          ) : (
            <Button
              label={createMutation.isPending ? t('Creating…') : t('Create & Start')}
              loading={createMutation.isPending}
              onPress={handleCreate}
            />
          )}
        </>
      }
    >
      <View style={styles.container}>
        {/* 5-Step Progress Indicator */}
        <View style={styles.stepperRow}>
          {STEPS.map((s) => {
            const active = step === s.num;
            const done = step > s.num;
            return (
              <Pressable
                key={s.num}
                accessibilityRole="button"
                onPress={() => setStep(s.num)}
                style={styles.stepCol}
              >
                <View style={[styles.stepCircle, (active || done) && styles.stepCircleActive]}>
                  <Text style={[styles.stepNum, (active || done) && styles.stepNumActive]}>
                    {s.num}
                  </Text>
                </View>
                <Text
                  style={[styles.stepLabel, active && styles.stepLabelActive]}
                  numberOfLines={1}
                >
                  {t(s.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* STEP 1: IMAGE */}
        {step === 1 ? (
          <View style={styles.stepBody}>
            <Text style={styles.sectionTitle}>{t('Choose Image')}</Text>
            <View style={styles.sourceRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSourceMode('registry')}
                style={[styles.sourceCard, sourceMode === 'registry' && styles.sourceCardActive]}
              >
                <Globe size={18} color={sourceMode === 'registry' ? colors.white : colors.ink2} />
                <Text style={styles.sourceText}>{t('From Registry')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSourceMode('local')}
                style={[styles.sourceCard, sourceMode === 'local' && styles.sourceCardActive]}
              >
                <HardDrive size={18} color={sourceMode === 'local' ? colors.white : colors.ink2} />
                <Text style={styles.sourceText}>{t('Local Images')}</Text>
              </Pressable>
            </View>

            <View style={styles.rowTwo}>
              <View style={styles.flexTwo}>
                <TextField
                  label={t('Image Name *')}
                  placeholder="nginx or ghcr.io/org/app"
                  value={imageName}
                  onChangeText={setImageName}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.flexOne}>
                <TextField
                  label={t('Tag')}
                  placeholder="latest"
                  value={tag}
                  onChangeText={setTag}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </View>

            {sourceMode === 'local' ? (
              <View style={styles.sectionCard}>
                <Text style={styles.cardHeading}>{t('Pulled Local Images')}</Text>
                {localImageTags.length === 0 ? (
                  <Text style={styles.hintText}>
                    {t('No local images pulled yet. Enter any image name above or pull one first.')}
                  </Text>
                ) : (
                  <View style={styles.chipsRow}>
                    {localImageTags.slice(0, 16).map((ref) => (
                      <Pressable
                        key={ref}
                        accessibilityRole="button"
                        onPress={() => handleSelectLocalImage(ref)}
                        style={[styles.chip, fullImage === ref && styles.chipActive]}
                      >
                        <Text style={styles.chipText}>{ref}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            ) : null}

            <Text style={styles.sectionTitle}>{t('Quick Templates')}</Text>
            <View style={styles.templatesGrid}>
              {QUICK_TEMPLATES.map((tpl) => {
                const selected = imageName === tpl.image;
                return (
                  <Pressable
                    key={tpl.key}
                    accessibilityRole="button"
                    onPress={() => handleSelectTemplate(tpl)}
                    style={[styles.templateCard, selected && styles.templateCardSelected]}
                  >
                    <View style={[styles.templateDot, { backgroundColor: tpl.color }]} />
                    <Text style={styles.templateName}>{tpl.name}</Text>
                    <Text style={styles.templateCat}>{t(tpl.category)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* STEP 2: CONFIGURE & ENV VARS */}
        {step === 2 ? (
          <View style={styles.stepBody}>
            <TextField
              label={t('Container Name *')}
              placeholder="my-app"
              value={containerName}
              onChangeText={setContainerName}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('Restart Policy')}</Text>
              <View style={styles.chipsRow}>
                {(['unless-stopped', 'always', 'on-failure', 'no'] as const).map((pol) => (
                  <Pressable
                    key={pol}
                    accessibilityRole="button"
                    onPress={() => setRestartPolicy(pol)}
                    style={[styles.chip, restartPolicy === pol && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{pol}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.rowTwo}>
              <View style={styles.flexOne}>
                <TextField
                  label={t('Memory (MB)')}
                  placeholder={t('No limit')}
                  hint={t('Empty = no limit')}
                  value={memoryMb}
                  onChangeText={setMemoryMb}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.flexOne}>
                <TextField
                  label={t('CPUs')}
                  placeholder={t('No limit')}
                  hint="e.g. 0.5 or 2"
                  value={cpus}
                  onChangeText={setCpus}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <TextField
              label={t('Command (optional)')}
              placeholder={t('Overrides the image command')}
              value={command}
              onChangeText={setCommand}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TextField
              label={t('WebUI URL (optional)')}
              placeholder="http://[IP]:[PORT:8080]"
              hint={t('[IP] stands for the server address and [PORT:80] for the mapped port.')}
              value={webUi}
              onChangeText={setWebUi}
              autoCapitalize="none"
              autoCorrect={false}
            />

            {/* Dynamic Environment Variables Builder */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardHeading}>{t('Environment Variables')}</Text>
                <Button
                  label={t('Add Variable')}
                  size="sm"
                  variant="secondary"
                  icon={<Plus size={13} color={colors.white} />}
                  onPress={() =>
                    setEnvRows((prev) => [...prev, { id: nextRowId(), key: '', value: '' }])
                  }
                />
              </View>
              {envRows.length === 0 ? (
                <Text style={styles.hintText}>{t('No environment variables configured.')}</Text>
              ) : (
                envRows.map((row, idx) => (
                  <View key={row.id} style={styles.dynamicRow}>
                    <View style={styles.flexOne}>
                      <TextField
                        placeholder="KEY"
                        value={row.key}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        style={styles.monoInput}
                        onChangeText={(text) =>
                          setEnvRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, key: text } : r)),
                          )
                        }
                      />
                    </View>
                    <View style={styles.flexOne}>
                      <TextField
                        placeholder="value"
                        value={row.value}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={styles.monoInput}
                        onChangeText={(text) =>
                          setEnvRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, value: text } : r)),
                          )
                        }
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Remove variable')}
                      onPress={() => setEnvRows((prev) => prev.filter((_, i) => i !== idx))}
                      style={styles.removeBtn}
                    >
                      <Trash2 size={15} color={colors.red} />
                    </Pressable>
                  </View>
                ))
              )}
            </View>
          </View>
        ) : null}

        {/* STEP 3: PORTS, VOLUMES & NETWORK */}
        {step === 3 ? (
          <View style={styles.stepBody}>
            {/* Dynamic Ports Builder */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardHeading}>{t('Port Mappings')}</Text>
                <Button
                  label={t('Add Port')}
                  size="sm"
                  variant="secondary"
                  icon={<Plus size={13} color={colors.white} />}
                  onPress={() => setPortRows((prev) => [...prev, { id: nextRowId(), mapping: '' }])}
                />
              </View>
              <Text style={styles.hintText}>
                {t('Format: host:container (e.g. 8080:80 or 127.0.0.1:8080:80/tcp)')}
              </Text>
              {portRows.length === 0 ? (
                <Text style={styles.hintText}>{t('No ports published.')}</Text>
              ) : (
                portRows.map((row, idx) => (
                  <View key={row.id} style={styles.dynamicRow}>
                    <View style={styles.flexOne}>
                      <TextField
                        placeholder="8080:80"
                        value={row.mapping}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={styles.monoInput}
                        onChangeText={(text) =>
                          setPortRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, mapping: text } : r)),
                          )
                        }
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Remove port')}
                      onPress={() => setPortRows((prev) => prev.filter((_, i) => i !== idx))}
                      style={styles.removeBtn}
                    >
                      <Trash2 size={15} color={colors.red} />
                    </Pressable>
                  </View>
                ))
              )}
            </View>

            {/* Dynamic Volumes Builder */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardHeading}>{t('Volumes & Bind Mounts')}</Text>
                <Button
                  label={t('Add Volume')}
                  size="sm"
                  variant="secondary"
                  icon={<Plus size={13} color={colors.white} />}
                  onPress={() =>
                    setVolumeRows((prev) => [
                      ...prev,
                      { id: nextRowId(), source: '', target: '', readOnly: false },
                    ])
                  }
                />
              </View>
              <Text style={styles.hintText}>
                {t('Mount a named volume (app_data) or host folder (/srv/app/config) into a container path.')}
              </Text>

              {existingVolumes.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.subLabel}>{t('Quick-add existing named volume')}</Text>
                  <View style={styles.chipsRow}>
                    {existingVolumes.slice(0, 10).map((vol) => (
                      <Pressable
                        key={vol.name}
                        accessibilityRole="button"
                        onPress={() =>
                          setVolumeRows((prev) => [
                            ...prev,
                            { id: nextRowId(), source: vol.name, target: '/data', readOnly: false },
                          ])
                        }
                        style={styles.chip}
                      >
                        <Text style={styles.chipText}>+ {vol.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {volumeRows.length === 0 ? (
                <Text style={styles.hintText}>{t('No volumes attached yet.')}</Text>
              ) : (
                volumeRows.map((row, idx) => (
                  <View key={row.id} style={styles.volumeCard}>
                    <View style={styles.rowTwo}>
                      <View style={styles.flexOne}>
                        <TextField
                          label={t('Host Path or Volume')}
                          placeholder="/srv/app/config"
                          value={row.source}
                          autoCapitalize="none"
                          autoCorrect={false}
                          style={styles.monoInput}
                          onChangeText={(text) =>
                            setVolumeRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, source: text } : r)),
                            )
                          }
                        />
                      </View>
                      <View style={styles.flexOne}>
                        <TextField
                          label={t('Container Path')}
                          placeholder="/config"
                          value={row.target}
                          autoCapitalize="none"
                          autoCorrect={false}
                          style={styles.monoInput}
                          onChangeText={(text) =>
                            setVolumeRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, target: text } : r)),
                            )
                          }
                        />
                      </View>
                    </View>
                    <View style={styles.volumeActionsRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          setVolumeRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, readOnly: !r.readOnly } : r)),
                          )
                        }
                        style={[styles.chip, row.readOnly && styles.chipActive]}
                      >
                        <Text style={styles.chipText}>
                          {row.readOnly ? t('Read-only (:ro)') : t('Read / Write')}
                        </Text>
                      </Pressable>
                      <Button
                        label={t('Remove')}
                        size="sm"
                        variant="ghost"
                        onPress={() => setVolumeRows((prev) => prev.filter((_, i) => i !== idx))}
                      />
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* Network Mode + Custom Networks */}
            <View style={styles.sectionCard}>
              <Text style={styles.cardHeading}>{t('Network')}</Text>
              <Text style={styles.hintText}>
                {t('Containers on the same custom network can reach each other by name.')}
              </Text>
              <View style={styles.chipsRow}>
                {(['bridge', 'host', 'none'] as const).map((net) => (
                  <Pressable
                    key={net}
                    accessibilityRole="button"
                    onPress={() => setNetworkMode(net)}
                    style={[styles.chip, networkMode === net && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{net}</Text>
                  </Pressable>
                ))}
                {customNetworks.map((net) => (
                  <Pressable
                    key={net.id}
                    accessibilityRole="button"
                    onPress={() => setNetworkMode(net.name)}
                    style={[styles.chip, networkMode === net.name && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{net.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        ) : null}

        {/* STEP 4: ADVANCED (GPU, DEVICES, PRIVILEGES, MORE) */}
        {step === 4 ? (
          <View style={styles.stepBody}>
            {/* GPU & Devices */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeadingWithIcon}>
                <Cpu size={15} color={colors.brand2} />
                <Text style={styles.cardHeading}>{t('Graphics Card (GPU) & Devices')}</Text>
              </View>
              <Text style={styles.hintText}>
                {nvidia?.cards.length && !nvidia.runtime
                  ? t(
                      'NVIDIA GPU detected, but nvidia-container-toolkit is not configured in Docker yet. Install it from Server Tools to pass NVIDIA GPUs to containers.',
                    )
                  : t('Enable GPU passthrough for video transcoding and AI workloads.')}
              </Text>

              <View style={styles.chipsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setGpu('')}
                  style={[styles.chip, gpu === '' && styles.chipActive]}
                >
                  <Text style={styles.chipText}>{t('None')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setGpu('dri')}
                  style={[styles.chip, gpu === 'dri' && styles.chipActive]}
                >
                  <Text style={styles.chipText}>
                    {driDrivers
                      ? t('Host GPU — /dev/dri ({drivers})', { drivers: driDrivers })
                      : t('Host GPU — /dev/dri')}
                  </Text>
                </Pressable>
                {nvidia?.runtime ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setGpu('nvidia')}
                    style={[styles.chip, gpu === 'nvidia' && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{t('NVIDIA — All GPUs')}</Text>
                  </Pressable>
                ) : null}
                {nvidia?.runtime
                  ? nvidia.cards.map((card) => {
                      const val = `nvidia:${card.index}`;
                      return (
                        <Pressable
                          key={card.index}
                          accessibilityRole="button"
                          onPress={() => setGpu(val)}
                          style={[styles.chip, gpu === val && styles.chipActive]}
                        >
                          <Text style={styles.chipText}>
                            {t('NVIDIA {index} — {name}', {
                              index: card.index,
                              name: card.name,
                            })}
                          </Text>
                        </Pressable>
                      );
                    })
                  : null}
              </View>

              {host?.devices && host.devices.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.subLabel}>{t('Server Devices')}</Text>
                  <View style={styles.deviceList}>
                    {host.devices.map((dev) => {
                      const checked = selectedDevices.includes(dev.path);
                      return (
                        <Pressable
                          key={dev.path}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          onPress={() => toggleDevice(dev.path)}
                          style={[styles.deviceItem, checked && styles.deviceItemChecked]}
                        >
                          <View style={[styles.checkSquare, checked && styles.checkSquareOn]}>
                            {checked ? <Check size={11} color={colors.white} strokeWidth={3} /> : null}
                          </View>
                          <View style={styles.flexOne}>
                            <Text style={styles.devicePath}>{dev.path}</Text>
                            <Text style={styles.hintText}>{t(dev.label)}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <TextField
                label={t('Other Devices (one per line)')}
                placeholder="/dev/ttyUSB0"
                hint={t('/dev/ttyUSB0 or /dev/ttyUSB0:/dev/ttyZigbee:r')}
                value={otherDevices}
                onChangeText={setOtherDevices}
                multiline
                numberOfLines={2}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.multilineMono}
              />
            </View>

            {/* Privileges & Capabilities */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeadingWithIcon}>
                <ShieldAlert size={15} color={colors.amber} />
                <Text style={styles.cardHeading}>{t('Privileges & Capabilities')}</Text>
              </View>
              <View style={styles.switchRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.switchTitle}>{t('Privileged Mode')}</Text>
                  <Text style={[styles.hintText, privileged && styles.amberHint]}>
                    {t(
                      'Grants full access to all host devices. Only enable for trusted images; specific capabilities are safer.',
                    )}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel={t('Privileged Mode')}
                  value={privileged}
                  onValueChange={setPrivileged}
                  trackColor={{ false: colors.lineStrong, true: colors.amber }}
                  thumbColor={colors.white}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.subLabel}>{t('Linux Capabilities')}</Text>
                <View style={styles.chipsRow}>
                  {COMMON_CAPS.map((cap) => {
                    const active = selectedCaps.includes(cap);
                    return (
                      <Pressable
                        key={cap}
                        accessibilityRole="button"
                        disabled={privileged}
                        onPress={() => toggleCap(cap)}
                        style={[
                          styles.chip,
                          active && styles.chipActive,
                          privileged && styles.chipDisabled,
                        ]}
                      >
                        <Text style={styles.chipText}>{cap}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <TextField
                label={t('Other Capabilities')}
                placeholder="SYS_RESOURCE PERFMON"
                hint={t('Space or comma separated capability names.')}
                value={otherCaps}
                editable={!privileged}
                onChangeText={setOtherCaps}
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.monoInput}
              />
            </View>

            {/* More Settings */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeadingWithIcon}>
                <Sliders size={15} color={colors.purple} />
                <Text style={styles.cardHeading}>{t('More Settings')}</Text>
              </View>
              <View style={styles.rowTwo}>
                <View style={styles.flexOne}>
                  <TextField
                    label={t('Hostname')}
                    placeholder="my-app"
                    value={hostname}
                    onChangeText={setHostname}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
                <View style={styles.flexOne}>
                  <TextField
                    label={t('User (UID:GID)')}
                    placeholder="1000:1000"
                    value={user}
                    onChangeText={setUser}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>
              <View style={styles.rowTwo}>
                <View style={styles.flexOne}>
                  <TextField
                    label={t('Working Directory')}
                    placeholder="/app"
                    value={workdir}
                    onChangeText={setWorkdir}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
                <View style={styles.flexOne}>
                  <TextField
                    label={t('Shared Memory (MB)')}
                    placeholder="64"
                    value={shmMb}
                    onChangeText={setShmMb}
                    keyboardType="numeric"
                  />
                </View>
              </View>
              <TextField
                label={t('Extra Hosts (one per line)')}
                placeholder="db:192.168.1.10"
                hint={t('name:address — extra /etc/hosts entries')}
                value={extraHosts}
                onChangeText={setExtraHosts}
                multiline
                numberOfLines={2}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.multilineMono}
              />
              <TextField
                label={t('Labels (one per line)')}
                placeholder="traefik.enable=true"
                hint={t('key=value — metadata for reverse proxies and automation')}
                value={labels}
                onChangeText={setLabels}
                multiline
                numberOfLines={2}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.multilineMono}
              />
            </View>
          </View>
        ) : null}

        {/* STEP 5: REVIEW */}
        {step === 5 ? (
          <View style={styles.stepBody}>
            <View style={styles.reviewCard}>
              <ListRow title={t('Name')} subtitle={containerName || '—'} borderBottom />
              <ListRow title={t('Image')} subtitle={fullImage || '—'} borderBottom />
              <ListRow
                title={t('Ports')}
                subtitle={resolvedPorts.length > 0 ? resolvedPorts.join(', ') : t('None')}
                borderBottom
              />
              <ListRow
                title={t('Volumes')}
                subtitle={resolvedVolumes.length > 0 ? resolvedVolumes.join(', ') : t('None')}
                borderBottom
              />
              <ListRow
                title={t('Environment Variables')}
                subtitle={
                  resolvedEnv.length > 0
                    ? t('{count} variable(s)', { count: String(resolvedEnv.length) })
                    : t('None')
                }
                borderBottom
              />
              <ListRow title={t('Restart Policy')} subtitle={restartPolicy} borderBottom />
              <ListRow title={t('Network')} subtitle={networkMode} borderBottom />
              <ListRow
                title={t('Resources')}
                subtitle={`${memoryMb ? `${memoryMb} MB` : t('Unlimited RAM')} · ${cpus ? `${cpus} CPU` : t('Unlimited CPU')}`}
                borderBottom
              />
              <ListRow title={t('GPU')} subtitle={gpuSummary} borderBottom />
              <ListRow
                title={t('Devices')}
                subtitle={resolvedDevices.length > 0 ? resolvedDevices.join(', ') : t('None')}
                borderBottom
              />
              <ListRow
                title={t('Privileges')}
                subtitle={
                  privileged
                    ? t('Privileged Mode')
                    : resolvedCaps.length > 0
                      ? resolvedCaps.join(', ')
                      : t('Standard')
                }
                borderBottom={Boolean(hostname || user || workdir || shmMb || resolvedLabels.length)}
              />
              {hostname || user || workdir || shmMb || resolvedLabels.length ? (
                <ListRow
                  title={t('More Settings')}
                  subtitle={[
                    hostname ? `host=${hostname}` : '',
                    user ? `user=${user}` : '',
                    workdir ? `dir=${workdir}` : '',
                    shmMb ? `shm=${shmMb}MB` : '',
                    resolvedLabels.length ? `${resolvedLabels.length} labels` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        {submitError ? (
          <View accessibilityRole="alert" style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{submitError}</Text>
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  stepCol: {
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  stepNum: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '700',
  },
  stepNumActive: {
    color: colors.white,
  },
  stepLabel: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  stepLabelActive: {
    color: colors.white,
    fontWeight: '700',
  },
  stepBody: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardHeadingWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  cardHeading: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  subLabel: {
    color: colors.ink2,
    fontSize: 12,
    fontWeight: '600',
  },
  sourceRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  sourceCard: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    gap: 5,
  },
  sourceCardActive: {
    backgroundColor: '#1e1645',
    borderColor: colors.purple,
  },
  sourceText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  rowTwo: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  flexTwo: {
    flex: 2,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.ink2,
    fontSize: 12.5,
    fontWeight: '600',
  },
  templatesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  templateCard: {
    width: '31%',
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    gap: 3,
  },
  templateCardSelected: {
    backgroundColor: '#1e1645',
    borderColor: colors.purple,
  },
  templateDot: {
    width: 14,
    height: 14,
    borderRadius: radii.pill,
    marginBottom: 2,
  },
  templateName: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  templateCat: {
    color: colors.muted,
    fontSize: 10,
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  chipDisabled: {
    opacity: 0.4,
  },
  chipText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  dynamicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  removeBtn: {
    width: 36,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: 'rgba(240, 67, 90, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(240, 67, 90, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  volumeCard: {
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  volumeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  deviceList: {
    gap: spacing.xs,
  },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  deviceItemChecked: {
    borderColor: colors.brand,
    backgroundColor: colors.navPill,
  },
  checkSquare: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSquareOn: {
    borderColor: colors.brandDeep,
    backgroundColor: colors.brandDeep,
  },
  devicePath: {
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  switchTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  amberHint: {
    color: colors.amber,
  },
  monoInput: {
    fontFamily: 'monospace',
    fontSize: 13,
  },
  multilineMono: {
    fontFamily: 'monospace',
    fontSize: 12.5,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  reviewCard: {
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    overflow: 'hidden',
  },
  hintText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  errorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: colors.red,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorBannerText: {
    color: colors.red,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
});
