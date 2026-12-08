# MAPSO Hoops 1.0: App Store listing

Work down this page in App Store Connect (Apps › MAPSO Hoops › Distribution). Fields are in the order the site shows them.
Character limits were checked. Anything in [brackets] is yours to fill in.

---

## 0. Before you start (one-time)

| Item | What to do |
|---|---|
| Support page and privacy policy | They need public URLs. The pages are ready in `store/site/` (see section 9). Publish them first. |
| Support email | Choose the address people should write to. It goes into the support page, the privacy policy and App Review info. |

---

## 1. Pricing and Availability (left menu › Monetization)

| Field | Enter |
|---|---|
| Price | **Free** (USD 0.00) |
| Availability | **United States only.** Click "Edit", deselect all, then select United States. |
| Why | A local NJ league app needs no other storefronts. This also skips the China security-assessment and AIGC banners: the rules Q&A uses AI, so China would need that filing. It also avoids the EU trader-status (DSA) requirement. |
| Tax category | Leave the default. |

## 2. App Information (left menu › General)

| Field | Enter | Limit |
|---|---|---|
| Name | `MAPSO Hoops` | 30 |
| Subtitle | `Map-SO youth basketball` | 23 / 30 |
| Category › Primary | **Sports** | |
| Category › Secondary | *(leave empty)* | |
| Content Rights | **Yes, it contains third-party content, and I have the necessary rights.** The schedules and scores are public league facts from jbl-hoops.com, and you have the club's permission for the logo. If you're not comfortable confirming this, ask the JBL office for a quick OK first. | |
| Age Rating | See section 4. | |
| Bundle ID | com.mapsohoops.app (already set) | |

## 3. App Privacy (left menu › Trust & Safety)

**Privacy Policy URL:** `[URL of privacy.html]`

Click **Get Started** › "Do you or your third-party partners collect data from this app?" › **Yes**. Then select exactly these two types:

| Data type | Used for | Linked to the person? | Used for tracking? |
|---|---|---|---|
| **Identifiers › Device ID** | App Functionality | **No** | **No** |
| **User Content › Other User Content** | App Functionality | **No** | **No** |

Why these two:
- **Device ID:** the push alert token, plus a random ID the app makes so it can cap rules questions at 25 a day.
- **Other User Content:** rules questions are sent through your server to Anthropic (Claude) to write the answer. The question text isn't stored by you.

Don't select anything else. There are no accounts, names, emails, location, contacts, analytics, crash reporting, ads or purchases.

The followed teams and settings stay on the phone, and data that never leaves the phone doesn't count as collected.

## 4. Age Rating (App Information › Age Rating › Edit)

Answer **None / No** to every content question: violence, sexual content, profanity, drugs, gambling, horror, medical, contests and so on.

| Question | Answer |
|---|---|
| Unrestricted web access | **No.** Links open in Safari, not inside the app. |
| User-generated content shared with other users | **No.** Rules questions are private to each person. |
| Messaging or chat between users | **No** |
| Advertising | **No** |
| Parental controls / age assurance | **No** |
| Made for Kids | **No.** The app is for parents and families. |

If the form asks whether the app includes AI-generated content or an AI assistant, answer **Yes** and describe it as "Answers questions about league rules, from the league's published rule book."

Expected result: **4+**.

## 5. iOS App Version 1.0 (the "1.0 Prepare for Submission" page)

### Previews and Screenshots
Upload the five PNGs from `store/screenshots/` to the **iPhone 6.9"** slot, in filename order. They are 1320 × 2868.

You don't need the 6.5" slot: Apple scales the 6.9" set down. The app is iPhone-only, so there's no iPad slot.

### Promotional Text (170 max, can be changed anytime without review)
```
Every Map-SO game in one place: today's scores, this week's schedule, division standings and gym directions. Pick your team and get an alert when a game ends or moves.
```

### Description (4,000 max)
```
MAPSO Hoops is the easy way for Map-SO basketball families to keep up with the season.

Follow your player's team and see everything that matters on game day:

• Scores – swipe through each day's games, with final scores as soon as the league posts them.
• Schedule – every game with date, time, home or away, and the gym.
• Standings – the full division table, with record, points, points for and against.
• Team pages – tap any team to see its record, streak, last five results, season stats ranked against the division, and every game on its schedule.
• Game previews – how the two teams compare before tip-off.
• Gym directions – one tap opens the gym in Apple Maps.
• Alerts – optional notifications for final scores, game-day reminders and schedule changes, for just the teams you follow.
• Rules questions – ask about JBL rules in plain English and get an answer drawn from the league's published rules. Answers are written by AI and the official rules always win.
• All Map-SO teams – see how every Map-SO team is doing this week.

No account, no ads and no tracking. Your followed teams stay on your phone.

MAPSO Hoops is an independent app for Map-SO families. It is not an official app of the JBL league. Schedules and scores come from the league's public website.
```

### Keywords (100 max; commas, no spaces)
```
youth,scores,schedule,standings,Mendham,Chester,Morris,NJ,girls,boys,travel,league,games,gym,coach
```
98 / 100. "Basketball" and "Hoops" are left out because they're already in the name and subtitle, which Apple indexes anyway. "JBL" is left out on purpose: it's also a well-known audio brand, and trademarks in keywords are a common rejection reason (guideline 2.3.7).

### Support URL and Marketing URL
| Field | Enter |
|---|---|
| Support URL | `[URL of support.html]` (required) |
| Marketing URL | *(leave empty)* |

### Version and copyright
| Field | Enter |
|---|---|
| Version | 1.0 (already set) |
| Copyright | `2026 Damien Eckert` |

### Build
Click **Add Build** and choose **1.0.0 (4)**. Encryption is already declared in the app (no non-exempt encryption), so there's no compliance question.

### App Review Information
| Field | Enter |
|---|---|
| Sign-in required | **Unchecked.** There are no accounts. |
| Contact name, phone, email | [yours] |
| Notes | paste the block below |

```
MAPSO Hoops is a free companion app for families in the Map-SO youth basketball club (Mendham/Chester, NJ). No sign-in is needed.

How to try it:
1. On first launch, pick any team (for example "Girls 6th Gold"), then allow or skip alerts.
2. Home shows that team's next game, last result and schedule. Tap the team name at the top to switch teams.
3. Scores: swipe left/right to move between days; tap a game for the preview.
4. Standings: tap any team to open its team page.
5. More › "Ask about the rules": ask e.g. "Can we press in 5th grade?" Answers are generated by Anthropic's Claude from the league's published rules, are limited to rules topics, and are labeled as AI with a link to the official rules.

Content: schedules, scores and standings are public facts from the league website (jbl-hoops.com). The app says in the app and in the description that it is not an official league app. The MAPSO BASKETBALL logo is used with the club's permission.

Data: no accounts, ads, analytics or tracking. Push alerts are optional and use an anonymous push token. The privacy policy is in the app under More › Privacy policy.
```

### Version Release
Choose **Manually release this version**, so you control the launch day after approval.

## 6. App Accessibility (left menu › Trust & Safety)

This is optional for now. If you fill it in, these are accurate:
- **Supported:** Dark Interface; Larger Text (system text sizes); Sufficient Contrast.
- **Leave unchecked:** VoiceOver, Voice Control, Captions, Audio Descriptions, Reduced Motion. They're untested, so don't claim them.

## 7. Things to leave alone

In-App Events, Custom Product Pages, Product Page Optimization, Promo Codes, Game Center, In-App Purchases and Subscriptions all stay empty.

## 8. App changes for review (done in build 4)

- **A privacy policy inside the app:** More › About › Privacy policy (guideline 5.1.1).
- **The rules screen names Anthropic's Claude** before the first question (guideline 5.1.2).

Choose build **1.0.0 (4)** in the Build section, not 3.

## 9. Support and privacy pages

They're in `store/site/`: `index.html` is the support page, `privacy.html` is the privacy policy. Replace `[support email]` in both. Then host them anywhere public, for example:
- **GitHub Pages:** the mapso-data-pull repo is public. Put the two files in a `docs/` folder on main, then Settings › Pages › "Deploy from branch: main /docs". The URLs become `https://deckertpersonal.github.io/mapso-data-pull/` and `…/privacy.html`.
- Or any site you already have.
