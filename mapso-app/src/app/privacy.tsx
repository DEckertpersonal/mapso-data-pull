import { ReactNode } from 'react';
import { Linking } from 'react-native';

import { Card, Screen, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Keep in step with store/site/privacy.html (the copy linked from the App Store listing).

function P({ children }: { children: ReactNode }) {
  return <T variant="body" style={{ lineHeight: 22, marginBottom: Spacing.sm }}>{children}</T>;
}

export default function PrivacyScreen() {
  const t = useTheme();
  return (
    <Screen title="Privacy Policy" subtitle="Effective December 8, 2026" updatedAt={null}>
      <Card>
        <P>
          MAPSO Hoops needs as little information about you as possible. There are no accounts, no ads, no analytics and no
          tracking. This page explains the little the app does handle.
        </P>
      </Card>

      <SectionTitle>Kept only on your phone</SectionTitle>
      <Card>
        <P>• The teams you follow and your alert choices.</P>
        <P>• A saved copy of recent schedules and scores, so the app opens quickly and works offline.</P>
        <P>• A random ID the app makes up. It isn’t tied to you, your phone or your Apple ID.</P>
        <P>Deleting the app deletes all of this.</P>
      </Card>

      <SectionTitle>Sent to our server</SectionTitle>
      <Card>
        <P>
          Alerts (only if you turn them on): we store your phone’s anonymous push token and which alerts you chose for which
          teams, so we can send them. Turning all alerts off removes the token. Alerts are delivered through Expo’s push
          service and Apple’s push notification service.
        </P>
        <P>
          Rules questions (only if you ask one): your question and the last few messages of that conversation go through our
          server to Anthropic, the maker of the Claude AI, which writes the answer. We don’t store the text of questions or
          answers. We keep only a daily count per random ID, to limit each phone to 25 questions a day. Anthropic handles the
          text under its own{' '}
          <T
            variant="body"
            style={{ color: t.accent }}
            onPress={() => Linking.openURL('https://www.anthropic.com/legal/privacy').catch(() => {})}>
            privacy policy
          </T>{' '}
          and doesn’t use it to train its models. Please don’t include names or personal details in questions.
        </P>
      </Card>

      <SectionTitle>Service providers</SectionTitle>
      <Card>
        <P>
          The app’s data is hosted by Supabase, and app updates and push alerts go through Expo. Like most online services,
          they may keep short-term server logs (such as IP addresses) for security and reliability. We don’t use them to
          identify anyone.
        </P>
      </Card>

      <SectionTitle>What we don’t do</SectionTitle>
      <Card>
        <P>• No sign-in, names, email addresses, contacts, photos or location.</P>
        <P>• No advertising, no selling or sharing of data, and no tracking across other apps or websites.</P>
      </Card>

      <SectionTitle>Children</SectionTitle>
      <Card>
        <P>The app is made for parents and families following a youth league. It doesn’t ask anyone, including children, for personal information.</P>
      </Card>

      <SectionTitle>Changes and contact</SectionTitle>
      <Card>
        <P>
          If this policy changes, we’ll update it here and on our website. Questions: use the Support link on the MAPSO Hoops
          App Store page.
        </P>
      </Card>
    </Screen>
  );
}
