// index.tsx

import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect } from "expo-router";
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { legalAgreed, onboardingDone } from "@/core/data/storage/device-flags";
import { usePersistedValue } from "@/core/data/storage/persisted-value";
import { useUser } from "@/core/data/storage/session-store";
import { HOME_ROUTE } from "@/core/logic/use-role-guard";
import { AppButton } from "@/shared/components/ui/app-button";
import { C, GRADIENT, OVERLAY } from "@/shared/constants/studia-colors";
import { FONT, RADIUS, SHADOW, SPACE } from "@/shared/constants/tokens";

const BUILDING = require("@/assets/images/omsu.jpg");
const LOGO = require("@/assets/images/omsc.logo.png");
const STUDIA_LOGO = require("@/assets/images/studia-mobile-logo.png");
const MASCOT = require("@/assets/images/studia-mascot.png");

export default function WelcomeScreen() {
  const router = useSafeRouter();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // Walang useFonts dito: ang _layout.tsx na ang nag-gate ng rendering.

  const compact = height < 700; // maliliit na phone
  const mascotSize = Math.min(width * 0.85, height * 0.4, 360);
  const logoSize = compact ? 64 : 80;

  // Once the Terms are accepted on this device, the landing screen and the Terms sheet never come
  // back: the app opens on "Choose account type" (core/data/storage/device-flags). The flags are
  // read before the splash hides, so this screen cannot flash first.
  const { value: agreed } = usePersistedValue(legalAgreed);

  // A still-valid session opens straight on that account's own home: no landing screen, no role
  // choice, no login form. The root layout awaits sessionReady before it renders anything, so the
  // user is already known here and this cannot flash. Signing out clears the session, and the app
  // then starts on the role choice with an empty login form — never naming the account that left.
  const user = useUser();

  // push (not replace) so Back returns to the welcome screen.
  const handleGetStarted = () => {
    void onboardingDone.set(true);
    router.push("/explore");
  };
  const handleLearnMore = () => router.push("/learn-more");

  if (user) return <Redirect href={HOME_ROUTE[user.role]} />;
  if (agreed) return <Redirect href="/explore" />;

  return (
    <View style={s.root}>
      <StatusBar style="light" />

      {/* Layer 1: brand gradient */}
      <LinearGradient
        colors={GRADIENT.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Layer 2: the campus photo, faint, so the screen keeps its place identity */}
      <Image
        source={BUILDING}
        style={[StyleSheet.absoluteFill, s.photo]}
        contentFit="cover"
        priority="high"
        accessible={false}
      />
      <View pointerEvents="none" style={s.glowTop} />

      {/* Layer 3: content */}
      <View style={[s.safe, { paddingTop: insets.top }]}>
        <View style={[s.hero, { marginTop: compact ? 12 : 32 }]}>
          <View style={s.logoPill}>
            <Image
              source={LOGO}
              style={{ width: logoSize, height: logoSize }}
              contentFit="contain"
              alt="OMSC logo"
            />
            <View style={s.logoDivider} />
            <Image
              source={STUDIA_LOGO}
              style={{ width: logoSize, height: logoSize }}
              contentFit="contain"
              alt="Studia logo"
            />
          </View>
          <Text style={[s.title, compact && s.titleCompact]}>OMSU AI-LMS</Text>
          <Text style={s.tagline}>
            AI-Powered Mobile Learning{"\n"}Management System
          </Text>
        </View>

        <View style={s.mascotWrap}>
          <View
            style={[
              s.mascotGlow,
              {
                width: mascotSize * 0.9,
                height: mascotSize * 0.9,
                borderRadius: mascotSize * 0.45,
              },
            ]}
          />
          <Image
            source={MASCOT}
            style={{ height: "100%", maxHeight: mascotSize, aspectRatio: 1 }}
            contentFit="contain"
            alt="Studia mascot"
          />
        </View>
      </View>

      {/* Bottom sheet with the two actions */}
      <View style={[s.panel, { paddingBottom: Math.max(insets.bottom, 16) + SPACE.sm }]}>
        <View style={s.grabber} />
        <View style={s.actions}>
          <AppButton label="Get Started" onPress={handleGetStarted} />
          <AppButton label="Learn More" variant="secondary" onPress={handleLearnMore} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.primaryDark },
  photo: { opacity: 0.14 },
  glowTop: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: OVERLAY.medium,
    top: -110,
    right: -90,
  },
  safe: { flex: 1, paddingHorizontal: SPACE.xl },

  hero: { alignItems: "center", gap: SPACE.xs },
  logoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.md,
    paddingVertical: SPACE.sm,
    paddingHorizontal: SPACE.lg,
    marginBottom: SPACE.md,
    borderRadius: RADIUS.pill,
    backgroundColor: OVERLAY.soft,
    borderWidth: 1,
    borderColor: OVERLAY.border,
  },
  logoDivider: { width: 1.5, height: 36, borderRadius: 1, backgroundColor: OVERLAY.dividerStrong },
  title: {
    color: C.white,
    fontSize: 34,
    lineHeight: 44,
    fontFamily: FONT.bold,
    letterSpacing: -0.5,
  },
  titleCompact: { fontSize: 28, lineHeight: 36 },
  tagline: {
    color: OVERLAY.textSoft,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    fontFamily: FONT.regular,
  },

  mascotWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: SPACE.sm },
  mascotGlow: { position: "absolute", backgroundColor: OVERLAY.medium },

  panel: {
    gap: SPACE.md,
    paddingTop: SPACE.md,
    paddingHorizontal: SPACE.xl,
    backgroundColor: C.white,
    borderTopLeftRadius: RADIUS.xxl + 8,
    borderTopRightRadius: RADIUS.xxl + 8,
    ...SHADOW.bar,
  },
  // Buttons keep a phone-like width on tablets instead of stretching edge to edge.
  actions: { width: "100%", maxWidth: 480, alignSelf: "center", gap: SPACE.md },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.border,
    marginBottom: SPACE.xs,
  },
});
