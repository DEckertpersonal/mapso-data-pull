import { router } from 'expo-router';
import { ActionSheetIOS, Platform } from 'react-native';

import { Button, Empty } from '@/components/ui';
import { divisionName } from '@/lib/divisions';
import { useFollow } from '@/state/follow';

/**
 * Opens a menu of the teams you follow (B1: the team name is the switcher).
 * Returns undefined when there is nothing to switch to, so screens can show a plain title.
 */
export function useTeamMenu(): (() => void) | undefined {
  const { followed, selected, select } = useFollow();
  if (followed.length === 0) return undefined;
  return () => {
    const labels = followed.map(l => (l === selected ? `${divisionName(l)}  ✓` : divisionName(l)));
    if (Platform.OS !== 'ios') {
      router.push('/teams');
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...labels, 'Edit teams', 'Cancel'], cancelButtonIndex: labels.length + 1, title: 'Show team' },
      i => {
        if (i < followed.length) select(followed[i]);
        else if (i === followed.length) router.push('/teams');
      },
    );
  };
}

export function PickTeamPrompt() {
  return (
    <Empty
      title="Which team is yours?"
      body="Follow a Map-SO team to see its games, scores and standings here."
      action={<Button label="Pick a team" onPress={() => router.push('/teams')} />}
    />
  );
}
