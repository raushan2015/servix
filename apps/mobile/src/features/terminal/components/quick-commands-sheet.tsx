// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  Activity,
  AlertTriangle,
  Box,
  Clock,
  Cpu,
  Database,
  FileText,
  Folder,
  Globe,
  HardDrive,
  Info,
  Layers,
  Network,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  Thermometer,
  Timer,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { Sheet } from '@/components/sheet';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface QuickCommandItem {
  id: string;
  name: string;
  cmd: string;
  icon: LucideIcon;
  color: string;
}

export interface QuickCommandGroup {
  key: string;
  label: string;
  commands: QuickCommandItem[];
}

export const QUICK_COMMAND_GROUPS: QuickCommandGroup[] = [
  {
    key: 'system',
    label: tk('System'),
    commands: [
      { id: 'sys-status', name: tk('System Status'), cmd: 'hostnamectl && uname -a', icon: Activity, color: '#f472b6' },
      { id: 'sys-health', name: tk('Check System Health'), cmd: 'free -h && uptime && df -h /', icon: Activity, color: '#f472b6' },
      { id: 'sys-mem', name: tk('Memory Usage'), cmd: 'free -h', icon: Cpu, color: '#fbbf24' },
      { id: 'sys-services', name: tk('Running Services'), cmd: 'systemctl list-units --type=service --state=running | head -30', icon: Box, color: '#60a5fa' },
      { id: 'sys-uptime', name: tk('Uptime'), cmd: 'uptime -p', icon: Clock, color: '#34d399' },
      { id: 'sys-os', name: tk('OS Info'), cmd: 'cat /etc/os-release && uname -a', icon: Info, color: '#38bdf8' },
      { id: 'sys-cpu', name: tk('CPU Info'), cmd: 'lscpu | head -20', icon: Cpu, color: '#fbbf24' },
      { id: 'sys-top-cpu', name: tk('Top CPU Processes'), cmd: 'ps aux --sort=-%cpu | head -10', icon: Activity, color: '#fb7185' },
      { id: 'sys-top-mem', name: tk('Top Memory Processes'), cmd: 'ps aux --sort=-%mem | head -10', icon: Layers, color: '#fb923c' },
      { id: 'sys-users', name: tk('Logged In Users'), cmd: 'w', icon: Users, color: '#818cf8' },
      { id: 'sys-logins', name: tk('Last Logins'), cmd: 'last -n 10', icon: Users, color: '#a78bfa' },
      { id: 'sys-time', name: tk('Date and Timezone'), cmd: 'timedatectl', icon: Clock, color: '#22d3ee' },
      { id: 'sys-temp', name: tk('Temperature'), cmd: 'sensors', icon: Thermometer, color: '#fb923c' },
      { id: 'sys-reboot', name: tk('Reboot Required'), cmd: '[ -f /var/run/reboot-required ] && echo Yes || echo No', icon: RotateCcw, color: '#facc15' },
    ],
  },
  {
    key: 'disk',
    label: tk('Disk'),
    commands: [
      { id: 'disk-usage', name: tk('Disk Usage'), cmd: 'df -h', icon: HardDrive, color: '#34d399' },
      { id: 'disk-smart', name: tk('Check Disk Smart'), cmd: 'ls /dev/sd? /dev/nvme?n1 2>/dev/null && for d in /dev/sd? /dev/nvme?n1; do smartctl -H "$d" 2>/dev/null; done', icon: HardDrive, color: '#34d399' },
      { id: 'disk-blk', name: tk('Block Devices'), cmd: 'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT', icon: HardDrive, color: '#2dd4bf' },
      { id: 'disk-inode', name: tk('Inode Usage'), cmd: 'df -i', icon: Database, color: '#4ade80' },
      { id: 'disk-mnt', name: tk('Mounted Filesystems'), cmd: 'findmnt --real', icon: Layers, color: '#a3e635' },
      { id: 'disk-var', name: tk('Largest Folders'), cmd: 'du -xh --max-depth=1 /var | sort -hr | head -10', icon: Folder, color: '#fbbf24' },
    ],
  },
  {
    key: 'network',
    label: tk('Network'),
    commands: [
      { id: 'net-status', name: tk('Network Status'), cmd: 'ip -brief addr && ip route', icon: Network, color: '#c084fc' },
      { id: 'net-test', name: tk('Network Test'), cmd: 'ping -c 4 8.8.8.8', icon: Network, color: '#c084fc' },
      { id: 'net-ip', name: tk('IP Addresses'), cmd: 'ip -br addr', icon: Network, color: '#38bdf8' },
      { id: 'net-route', name: tk('Routing Table'), cmd: 'ip route', icon: Network, color: '#818cf8' },
      { id: 'net-ports', name: tk('Open Ports'), cmd: 'ss -tulpn', icon: Shield, color: '#22d3ee' },
      { id: 'net-summary', name: tk('Connection Summary'), cmd: 'ss -s', icon: Activity, color: '#a78bfa' },
      { id: 'net-dns', name: tk('DNS Check'), cmd: 'dig +short google.com', icon: Globe, color: '#60a5fa' },
      { id: 'net-public', name: tk('Public IP'), cmd: 'curl -s ifconfig.me', icon: Globe, color: '#2dd4bf' },
    ],
  },
  {
    key: 'docker',
    label: tk('Docker'),
    commands: [
      { id: 'dkr-ps', name: tk('Docker Containers'), cmd: 'docker ps', icon: Box, color: '#60a5fa' },
      { id: 'dkr-all', name: tk('All Containers'), cmd: 'docker ps -a', icon: Box, color: '#38bdf8' },
      { id: 'dkr-stats', name: tk('Container Stats'), cmd: 'docker stats --no-stream', icon: Activity, color: '#22d3ee' },
      { id: 'dkr-df', name: tk('Docker Disk Usage'), cmd: 'docker system df', icon: HardDrive, color: '#34d399' },
      { id: 'dkr-unhealthy', name: tk('Unhealthy Containers'), cmd: 'docker ps --filter health=unhealthy --filter status=restarting', icon: AlertTriangle, color: '#fbbf24' },
      { id: 'dkr-images', name: tk('Docker Images'), cmd: 'docker images', icon: Layers, color: '#818cf8' },
      { id: 'dkr-volumes', name: tk('Docker Volumes'), cmd: 'docker volume ls', icon: Database, color: '#c084fc' },
    ],
  },
  {
    key: 'logs-security',
    label: tk('Logs and Security'),
    commands: [
      { id: 'log-sys', name: tk('System Logs'), cmd: 'journalctl -xe -n 50 --no-pager', icon: RefreshCw, color: '#22d3ee' },
      { id: 'log-dmesg', name: tk('Kernel Errors'), cmd: 'dmesg --level=err,warn | tail -30', icon: AlertTriangle, color: '#fb7185' },
      { id: 'log-auth', name: tk('Failed Logins'), cmd: 'grep "Failed password" /var/log/auth.log | tail -20', icon: Shield, color: '#f87171' },
      { id: 'sec-cron', name: tk('Cron Jobs'), cmd: 'crontab -l', icon: Timer, color: '#fbbf24' },
      { id: 'sec-ufw', name: tk('Firewall Status'), cmd: 'ufw status verbose', icon: Shield, color: '#34d399' },
    ],
  },
  {
    key: 'unraid',
    label: tk('Unraid'),
    commands: [
      { id: 'unraid-array', name: tk('Array Status'), cmd: 'cat /proc/mdstat', icon: Server, color: '#fb923c' },
      { id: 'unraid-syslog', name: tk('Syslog Tail'), cmd: 'tail -n 50 /var/log/syslog', icon: FileText, color: '#22d3ee' },
    ],
  },
];

export const TOTAL_QUICK_COMMANDS = QUICK_COMMAND_GROUPS.reduce(
  (sum, group) => sum + group.commands.length,
  0,
);

export interface QuickCommandsSheetProps {
  visible: boolean;
  onClose: () => void;
  onRunCommand: (cmd: string) => void;
}

export function QuickCommandsSheet({
  visible,
  onClose,
  onRunCommand,
}: QuickCommandsSheetProps) {
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');

  const visibleGroups = useMemo(() => {
    const term = query.trim().toLowerCase();
    return QUICK_COMMAND_GROUPS.filter(
      (group) => selectedGroup === 'all' || group.key === selectedGroup,
    )
      .map((group) => ({
        ...group,
        commands: group.commands.filter(
          (cmd) =>
            !term ||
            t(cmd.name).toLowerCase().includes(term) ||
            cmd.name.toLowerCase().includes(term) ||
            cmd.cmd.toLowerCase().includes(term) ||
            t(group.label).toLowerCase().includes(term),
        ),
      }))
      .filter((group) => group.commands.length > 0);
  }, [query, selectedGroup]);

  const matchingCount = visibleGroups.reduce((sum, group) => sum + group.commands.length, 0);

  const handleRun = (cmd: string) => {
    onClose();
    onRunCommand(cmd);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('System Quick Commands')}
      testID="terminal-quick-commands-sheet"
    >
      <View style={styles.container}>
        {/* Search Bar + Count Pill */}
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <Search size={14} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('Filter commands...')}
              placeholderTextColor={colors.muted}
              accessibilityLabel={t('Filter commands...')}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Clear search')}
                onPress={() => setQuery('')}
                hitSlop={6}
              >
                <X size={14} color={colors.ink2} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countText}>
              {matchingCount}/{TOTAL_QUICK_COMMANDS}
            </Text>
          </View>
        </View>

        {/* Category Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          <Pressable
            accessibilityRole="button"
            testID="quick-cmd-cat-all"
            onPress={() => setSelectedGroup('all')}
            style={[styles.chip, selectedGroup === 'all' && styles.chipActive]}
          >
            <Text style={[styles.chipText, selectedGroup === 'all' && styles.chipTextActive]}>
              {t('All')}
            </Text>
          </Pressable>
          {QUICK_COMMAND_GROUPS.map((group) => {
            const active = selectedGroup === group.key;
            return (
              <Pressable
                key={group.key}
                accessibilityRole="button"
                testID={`quick-cmd-cat-${group.key}`}
                onPress={() => setSelectedGroup(group.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {t(group.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Grouped Command List */}
        {visibleGroups.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>{t('No matching commands.')}</Text>
          </View>
        ) : (
          <View style={styles.groupsStack}>
            {visibleGroups.map((group) => (
              <View key={group.key} style={styles.groupBlock}>
                <Text style={styles.groupTitle}>{t(group.label)}</Text>
                <View style={styles.groupCard}>
                  {group.commands.map((cmd, idx) => {
                    const Icon = cmd.icon;
                    const isLast = idx === group.commands.length - 1;
                    return (
                      <View
                        key={cmd.id}
                        style={[styles.cmdRow, !isLast && styles.cmdRowBorder]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => handleRun(cmd.cmd)}
                          style={({ pressed }) => [
                            styles.cmdMain,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.iconBadge,
                              {
                                backgroundColor: `${cmd.color}1f`,
                                borderColor: `${cmd.color}47`,
                              },
                            ]}
                          >
                            <Icon size={15} color={cmd.color} />
                          </View>
                          <View style={styles.cmdMeta}>
                            <Text style={styles.cmdName} numberOfLines={1}>
                              {t(cmd.name)}
                            </Text>
                            <Text style={styles.cmdCode} numberOfLines={1}>
                              {cmd.cmd}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${t('Run')} ${t(cmd.name)}`}
                          testID={`quick-cmd-run-${cmd.id}`}
                          onPress={() => handleRun(cmd.cmd)}
                          style={({ pressed }) => [styles.runBtn, pressed && styles.pressed]}
                        >
                          <Play size={11} color={colors.brand2} />
                          <Text style={styles.runBtnText}>{t('Run')}</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    height: 36,
  },
  searchInput: {
    flex: 1,
    color: colors.white,
    fontSize: 12.5,
    paddingVertical: 0,
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  countText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chipsScroll: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel2,
  },
  chipActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  chipText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.white,
  },
  groupsStack: {
    gap: spacing.md,
  },
  groupBlock: {
    gap: 6,
  },
  groupTitle: {
    color: colors.ink2,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  groupCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.app,
    overflow: 'hidden',
  },
  cmdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  cmdRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  cmdMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cmdMeta: {
    flex: 1,
    minWidth: 0,
  },
  cmdName: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '600',
  },
  cmdCode: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 10.5,
    marginTop: 1,
  },
  runBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
  },
  runBtnText: {
    color: colors.brand2,
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.72,
  },
});
