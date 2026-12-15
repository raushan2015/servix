// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatActivity, ChatActivityAction } from '@servix/types';
import {
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Eye,
  FilePenLine,
  FilePlus2,
  Globe,
  ListTodo,
  PenLine,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

const ACTION_COLOR: Record<ChatActivityAction, string> = {
  thinking: '#c4b5fd',
  reading: '#7dd3fc',
  searching: '#67e8f9',
  writing: '#6ee7b7',
  editing: '#fcd34d',
  creating: '#6ee7b7',
  deleting: '#fda4af',
  fetching: '#a5b4fc',
  planning: '#f0abfc',
  running: colors.brand2,
};

function ActionIcon({ action }: { action: ChatActivityAction }) {
  const color = ACTION_COLOR[action];
  switch (action) {
    case 'thinking':
      return <Brain size={13} color={color} />;
    case 'reading':
      return <Eye size={13} color={color} />;
    case 'searching':
      return <Search size={13} color={color} />;
    case 'writing':
      return <PenLine size={13} color={color} />;
    case 'editing':
      return <FilePenLine size={13} color={color} />;
    case 'creating':
      return <FilePlus2 size={13} color={color} />;
    case 'deleting':
      return <Trash2 size={13} color={color} />;
    case 'fetching':
      return <Globe size={13} color={color} />;
    case 'planning':
      return <ListTodo size={13} color={color} />;
    case 'running':
      return <Terminal size={13} color={color} />;
  }
}

/** Human-readable verb for one AI agent activity action. */
export function activityVerb(action: ChatActivityAction, active: boolean): string {
  switch (action) {
    case 'thinking':
      return active ? t('Thinking') : t('Thought');
    case 'reading':
      return active ? t('Reading') : t('Read');
    case 'searching':
      return active ? t('Searching') : t('Searched');
    case 'writing':
      return active ? t('Writing') : t('Wrote');
    case 'editing':
      return active ? t('Editing') : t('Edited');
    case 'creating':
      return active ? t('Creating') : t('Created');
    case 'deleting':
      return active ? t('Deleting') : t('Deleted');
    case 'fetching':
      return active ? t('Fetching') : t('Fetched');
    case 'planning':
      return active ? t('Planning') : t('Planned');
    case 'running':
      return active ? t('Running') : t('Ran');
  }
}

/** Full live status label for one activity item (e.g. "Reading /etc/nginx/nginx.conf…"). */
export function activityLabel(activity: ChatActivity): string {
  const active = activity.state === 'running';
  const verb = activityVerb(activity.action, active);
  const base = activity.target ? `${verb} ${activity.target}` : verb;
  return active ? `${base}…` : base;
}

export interface ChatActivityListProps {
  activities: ChatActivity[];
  pending: boolean;
}

/**
 * Live and completed activity list inside a mobile assistant message: shows exact actions (reading, writing,
 * editing, creating, searching, thinking, running) while working, and collapses cleanly once finished.
 */
export function ChatActivityList({ activities, pending }: ChatActivityListProps) {
  const [expanded, setExpanded] = useState(false);
  if (!activities.length) return null;

  const visible = pending && !expanded && activities.length > 6 ? activities.slice(-6) : activities;
  const open = pending || expanded;
  const latest = activities.at(-1);

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setExpanded((v) => !v)}
        style={styles.header}
      >
        {open ? (
          <ChevronDown size={14} color={colors.ink2} />
        ) : (
          <ChevronRight size={14} color={colors.ink2} />
        )}
        <Text style={styles.title}>
          {pending ? t('Agent activity') : t('Agent activity ({count})', { count: activities.length })}
        </Text>
        {!open && latest ? (
          <Text style={styles.preview} numberOfLines={1}>
            · {activityLabel(latest)}
          </Text>
        ) : null}
        {pending && activities.length > 6 ? (
          <Text style={styles.more}>
            {expanded ? t('Show recent') : t('Show all ({count})', { count: activities.length })}
          </Text>
        ) : null}
      </Pressable>
      {open ? (
        <View style={styles.list}>
          {visible.map((a) => (
            <View key={a.id} style={styles.row}>
              {a.state === 'running' ? (
                <ActivityIndicator size="small" color={colors.brand2} style={styles.spinner} />
              ) : a.state === 'failed' ? (
                <CircleAlert size={13} color={colors.red} />
              ) : (
                <Check size={13} color={colors.green} />
              )}
              <ActionIcon action={a.action} />
              <Text style={styles.verb}>{activityVerb(a.action, a.state === 'running')}</Text>
              <Text style={styles.target} numberOfLines={1}>
                {a.target}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.topbar,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  title: {
    color: colors.ink,
    fontSize: 11.5,
    fontWeight: '600',
  },
  preview: {
    flex: 1,
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 10.5,
  },
  more: {
    marginLeft: 'auto',
    color: colors.brand2,
    fontSize: 10.5,
    fontWeight: '600',
  },
  list: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  spinner: {
    transform: [{ scale: 0.7 }],
    marginHorizontal: -3,
  },
  verb: {
    color: colors.ink,
    fontSize: 11.5,
    fontWeight: '600',
  },
  target: {
    flex: 1,
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 10.5,
  },
});
