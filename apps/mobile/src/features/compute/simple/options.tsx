// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ui } from './styles';

export function Options<T extends string>({ labels, value, choose, disabled }: {
  labels: Record<T, string>; value?: T; choose: (id: T) => void; disabled?: boolean;
}) {
  return <View style={ui.row}>
    {(Object.keys(labels) as T[]).map(id => <Pressable key={id} accessibilityRole="radio"
      accessibilityState={{ checked: value === id, disabled }} accessibilityLabel={labels[id]}
      disabled={disabled} onPress={() => choose(id)} style={[ui.option, id === value && ui.selected]}>
      <Text style={ui.body}>{labels[id]}</Text>
    </Pressable>)}
  </View>;
}
