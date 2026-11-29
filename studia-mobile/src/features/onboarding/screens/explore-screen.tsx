// explore.tsx

import { BUTTON } from "@/shared/constants/tokens";
import { legalAgreed } from "@/core/data/storage/device-flags";
import { usePersistedValue } from "@/core/data/storage/persisted-value";
import { useAppStatus } from "@/core/logic/app-status";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppButton } from "@/shared/components/ui/app-button";
import { C, OVERLAY } from "@/shared/constants/studia-colors";

const STUDIA_LOGO = require("@/assets/images/studia-mobile-logo.png");
const STUDENT_ICON = require("@/assets/images/student.png");
const INSTRUCTOR_ICON = require("@/assets/images/instructor.png");

type Role = "student" | "instructor";

const ROLES: { id: Role; title: string; desc: string; icon: number }[] = [
  {
    id: "student",
    title: "Student",
    desc: "Access your courses, materials, quizzes, and AI learning assistant.",
    icon: STUDENT_ICON,
  },
  {
    id: "instructor",
    title: "Instructor",
    desc: "Manage courses, materials, assessments, and monitor student progress.",
    icon: INSTRUCTOR_ICON,
  },
];

// Built-in copy, shown only until the admin posts the Terms and Privacy text (Settings > Legal, stored in
// the database and read through app_status()), or when the phone cannot reach the server.
const TERMS: { title: string; body: string }[] = [
  {
    title: "1. Using STUDIA",
    body: "STUDIA Mobile is provided by Occidental Mindoro State University – Mamburao Campus for learning and academic activities. Use your own account, keep your login private, and do not upload content you do not have the right to share.",
  },
  {
    title: "2. Information we collect",
    body: "We collect your name, school email, role, course enrollments, submissions, quiz results, and app activity so the app can work and your instructors can follow your progress.",
  },
  {
    title: "3. AI features",
    body: "Lecture videos, documents, and text you upload may be processed by AI services to create transcripts, summaries, study plans, and quizzes. AI output can contain mistakes, so double-check important details.",
  },
  {
    title: "4. How your data is used",
    body: "Your data is used only for academic and app-improvement purposes. We do not sell your personal information. Access is limited to authorized school personnel and the services needed to run the app.",
  },
  {
    title: "5. Your rights",
    body: "Under the Data Privacy Act of 2012 (RA 10173), you may ask to access, correct, or request deletion of your personal data. Contact the campus data protection officer for any request.",
  },
  {
    title: "6. Changes",
    body: "We may update these terms and the privacy policy. We will notify you in the app when something important changes.",
  },
];

/** The admin's posted text as sheet blocks: one block per paragraph group, under its own heading. */
function postedBlocks(legal: { terms: string; privacy: string } | undefined): { title: string; body: string }[] {
  if (!legal) return [];
  const parts = (text: string) => text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
  const blocks = [
    ...parts(legal.terms).map((body, i) => ({ title: i === 0 ? "Terms of use" : "", body })),
    ...parts(legal.privacy).map((body, i) => ({ title: i === 0 ? "Privacy policy" : "", body })),
  ];
  return blocks;
}

export default function ExploreScreen() {
  const posted = postedBlocks(useAppStatus()?.legal);
  const terms = posted.length ? posted : TERMS;
  const router = useSafeRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  // Responsive breakpoints (base sa taas ng screen)
  const compact = height < 700; // maliliit na phone / landscape
  const tiny = height < 600; // sobrang liit: itatago ang subtitle
  const topPad = insets.top + (compact ? 8 : 14);
  const bottomPad = Math.max(insets.bottom, 16) + 8;

  // The acceptance lives on the device (core/data/storage/device-flags), so the sheet is shown
  // once per install: after "Agree and continue" this screen opens straight on the role choice,
  // and the landing screen is skipped too. Clearing the app's data brings both back.
  const { value: alreadyAgreed, set: rememberAgreed } = usePersistedValue(legalAgreed);
  const [consentOpen, setConsentOpen] = useState(!alreadyAgreed);
  const [agreed, setAgreed] = useState(false);
  const [role, setRole] = useState<Role | null>(null);

  // 0 = hidden, 1 = shown. Isang value lang ang nagpapagalaw ng backdrop at sheet.
  // Created once through lazy state: a ref's .current may not be read during render.
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  const closeSheet = (onDone: () => void) => {
    Animated.timing(progress, {
      toValue: 0,
      duration: 260,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onDone();
    });
  };

  // Hindi na kailangan ng `if (!agreed)` guard: disabled na ang button hangga't hindi naka-check.
  const handleAgree = () => {
    rememberAgreed(true);
    closeSheet(() => setConsentOpen(false));
  };

  // Declining is only reachable before the flag is set, so the landing screen still exists behind
  // us. `replace` (not back) keeps the stack correct when this screen was opened by a redirect.
  const handleDecline = () => {
    closeSheet(() => {
      setConsentOpen(false);
      router.replace("/");
    });
  };

  const handleContinue = () => {
    if (!role) return;
    router.push({ pathname: "/auth", params: { role } });
  };

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [height * 0.6, 0],
  });

  const ctaLabel = role ? `Continue as ${role}` : "Select role";

  return (
    <View style={s.root}>
      {/* Hero */}
      <View
        style={[
          s.hero,
          { paddingTop: topPad, paddingBottom: compact ? 24 : 36 },
        ]}
      >
        <View style={s.blobA} />
        <View style={s.blobB} />

        {/* No back button: once the Terms are accepted there is no landing screen to return to
            (A4). Declining inside the sheet is the only way back, and only on a first run. */}

        <View style={[s.logoRing, compact && s.logoRingCompact]}>
          <Image
            source={STUDIA_LOGO}
            style={[s.logo, compact && s.logoCompact]}
            contentFit="contain"
            alt="Studia logo"
          />
        </View>
        <Text style={[s.heroTitle, compact && s.heroTitleCompact]}>
          Choose account type
        </Text>
        {!tiny && (
          <Text style={s.heroSub}>
            Select the role that matches how you will use STUDIA.
          </Text>
        )}
      </View>

      {/* Role cards */}
      <ScrollView
        style={s.list}
        contentContainerStyle={s.listContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {ROLES.map((r) => {
          const selected = role === r.id;
          return (
            <Pressable
              key={r.id}
              onPress={() => setRole(r.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${r.title}. ${r.desc}`}
              style={({ pressed }) => [
                s.roleCard,
                compact && s.roleCardCompact,
                selected && s.roleCardActive,
                pressed && s.roleCardPressed,
              ]}
            >
              <View
                style={[
                  s.roleIcon,
                  compact && s.roleIconCompact,
                  selected && s.roleIconActive,
                ]}
              >
                <Image
                  source={r.icon}
                  style={[s.roleIconImg, compact && s.roleIconImgCompact]}
                  contentFit="contain"
                  accessible={false}
                />
              </View>
              <View style={s.roleText}>
                <Text style={s.roleTitle}>{r.title}</Text>
                <Text style={s.roleDesc}>{r.desc}</Text>
              </View>
              <View style={[s.radio, selected && s.radioActive]}>
                {selected && (
                  <Ionicons name="checkmark" size={14} color={C.white} />
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* CTA */}
      <View style={[s.footer, { paddingBottom: bottomPad }]}>
        <AppButton label={ctaLabel} onPress={handleContinue} disabled={!role} />
      </View>

      {/* Terms & privacy sheet */}
      <Modal
        visible={consentOpen}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={handleDecline}
      >
        <View style={s.modalRoot}>
          <Animated.View
            style={[StyleSheet.absoluteFill, s.backdrop, { opacity: progress }]}
          />

          <Animated.View
            style={[
              s.sheet,
              {
                maxHeight: height * (compact ? 0.94 : 0.86),
                paddingBottom: bottomPad,
                transform: [{ translateY }],
              },
            ]}
          >
            <View style={s.handle} />

            {!compact && (
              <View style={s.sheetBadge}>
                <Ionicons name="shield-checkmark" size={26} color={C.primary} />
              </View>
            )}
            <Text style={s.sheetTitle}>Terms and privacy</Text>
            {!compact && (
              <Text style={s.sheetSub}>
                Please review before creating your account.
              </Text>
            )}

            <ScrollView
              style={s.termsBox}
              contentContainerStyle={s.termsContent}
              showsVerticalScrollIndicator
            >
              {terms.map((t, i) => (
                <View key={`${i}-${t.title}`} style={s.termBlock}>
                  {t.title ? <Text style={s.termTitle}>{t.title}</Text> : null}
                  <Text style={s.termBody}>{t.body}</Text>
                </View>
              ))}
            </ScrollView>

            <Pressable
              onPress={() => setAgreed((v) => !v)}
              style={s.checkRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed }}
            >
              <View style={[s.checkbox, agreed && s.checkboxActive]}>
                {agreed && (
                  <Ionicons name="checkmark" size={16} color={C.white} />
                )}
              </View>
              <Text style={s.checkText}>
                I have read and agree to the Terms and Conditions and the
                Privacy Policy.
              </Text>
            </Pressable>

            <AppButton
              label="Agree and continue"
              onPress={handleAgree}
              disabled={!agreed}
            />

            <Pressable
              onPress={handleDecline}
              hitSlop={8}
              style={s.decline}
              accessibilityRole="button"
            >
              <Text style={s.declineText}>Decline</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.surface },

  /* Hero (same language as learn-more) */
  hero: {
    backgroundColor: C.primaryDark,
    alignItems: "center",
    paddingHorizontal: 24,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: "hidden",
    gap: 8,
  },
  blobA: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: C.primary,
    opacity: 0.45,
    top: -90,
    right: -70,
  },
  blobB: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: C.lavender,
    opacity: 0.12,
    bottom: -60,
    left: -50,
  },
  back: {
    position: "absolute",
    left: 16,
    width: BUTTON.icon,
    height: BUTTON.icon,
    borderRadius: BUTTON.icon / 2,
    backgroundColor: OVERLAY.soft,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  logoRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: OVERLAY.medium,
    borderWidth: 1,
    borderColor: OVERLAY.border,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  logoRingCompact: { width: 64, height: 64, borderRadius: 32, marginTop: 4 },
  logo: { width: 60, height: 60 },
  logoCompact: { width: 44, height: 44 },
  heroTitle: {
    color: C.white,
    fontSize: 26,
    lineHeight: 34,
    fontFamily: "Poppins_700Bold",
    textAlign: "center",
    marginTop: 6,
  },
  heroTitleCompact: { fontSize: 22, lineHeight: 30, marginTop: 2 },
  heroSub: {
    color: C.lavender,
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: "Poppins_400Regular",
    textAlign: "center",
    maxWidth: 320,
  },

  /* Role cards */
  list: { flex: 1 },
  listContent: {
    padding: 20,
    gap: 14,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  roleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.border,
  },
  roleCardCompact: { padding: 12, gap: 12 },
  roleCardActive: { backgroundColor: C.lavenderSoft, borderColor: C.primary },
  roleCardPressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },
  roleIcon: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: C.lavenderSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  roleIconCompact: { width: 56, height: 56, borderRadius: 16 },
  roleIconActive: { backgroundColor: C.white },
  roleIconImg: { width: 46, height: 46 },
  roleIconImgCompact: { width: 38, height: 38 },
  roleText: { flex: 1, gap: 2 },
  roleTitle: { color: C.text, fontSize: 17, fontFamily: "Poppins_700Bold" },
  roleDesc: {
    color: C.muted,
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: "Poppins_400Regular",
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioActive: { backgroundColor: C.primary, borderColor: C.primary },

  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    width: "100%",
    maxWidth: 608,
    alignSelf: "center",
  },

  /* Consent sheet */
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: OVERLAY.scrimStrong },
  sheet: {
    backgroundColor: C.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 10,
    gap: 12,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    marginBottom: 4,
  },
  sheetBadge: {
    alignSelf: "center",
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: C.lavenderSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: {
    color: C.text,
    fontSize: 20,
    lineHeight: 28,
    fontFamily: "Poppins_700Bold",
    textAlign: "center",
  },
  sheetSub: {
    color: C.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Poppins_400Regular",
    textAlign: "center",
    marginTop: -6,
  },
  termsBox: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 110,
    backgroundColor: C.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  termsContent: { padding: 16, gap: 14 },
  termBlock: { gap: 3 },
  termTitle: {
    color: C.text,
    fontSize: 13.5,
    fontFamily: "Poppins_600SemiBold",
  },
  termBody: {
    color: C.muted,
    fontSize: 12.5,
    lineHeight: 19,
    fontFamily: "Poppins_400Regular",
  },

  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: { backgroundColor: C.primary },
  checkText: {
    flex: 1,
    color: C.text,
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: "Poppins_400Regular",
  },
  decline: { alignSelf: "center", paddingVertical: 6 },
  declineText: {
    color: C.muted,
    fontSize: 13.5,
    fontFamily: "Poppins_600SemiBold",
  },
});
