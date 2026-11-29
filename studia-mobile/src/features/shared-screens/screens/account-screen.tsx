// account-screen.tsx — one implementation, role-aware via `role` (profile comes from
// useRoleUser(role), which is the signed-in user loaded from the database).
import { useState } from "react";
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import Constants from "expo-constants";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { displayName, tagLabel, useRoleUser } from "@/core/data/storage/session-store";
import { signOut } from "@/core/logic/sign-out";
import type { Role } from "@/core/types/role";
import { Avatar } from "@/shared/components/ui/avatar";
import { HeroCard } from "@/shared/components/ui/hero-card";
import { ConfirmDialog } from "@/shared/components/ui/confirm-dialog";
import { Icon } from "@/shared/components/ui/icon";
import { ListRow } from "@/shared/components/ui/list-row";
import { PageTitle } from "@/shared/components/ui/page-title";
import { Screen } from "@/shared/components/ui/screen";
import { C, OVERLAY } from "@/shared/constants/studia-colors";
import { FONT, RADIUS, SHADOW, SPACE } from "@/shared/constants/tokens";
import { useSafeBack } from "@/shared/hooks/use-safe-back";

export function AccountScreen({ role }: { role: Role }) {
  const user = useRoleUser(role);
  const router = useSafeRouter();
  const goBack = useSafeBack(`/${role}/home`);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  if (!user) return null;

  const logout = () => {
    // signOut() also clears the query + image caches, so the next account never sees this one's
    // classes, grades or avatars. Navigation happens immediately; the purge finishes behind it.
    void signOut();
    // Goes straight to the auth screen, carrying the role so it can open on the right tab.
    router.replace({ pathname: "/auth", params: { role } });
  };

  return (
    <Screen role={role} scope={`${role}/account`}>
      <PageTitle title="Account" onBack={goBack} />
      <HeroCard style={s.profileCard}>
        <View style={s.avatarRing}>
          <Avatar name={displayName(user)} uri={user.avatarUri} size={64} />
        </View>
        <View style={s.profileText}>
          <Text style={s.profileName} numberOfLines={2}>
            {displayName(user)}
          </Text>
          <Text style={s.profileEmail} numberOfLines={1}>
            {user.email}
          </Text>
          <View style={s.roleTag}>
            <Text style={s.roleTagText}>{tagLabel(user)}</Text>
          </View>
        </View>
      </HeroCard>

      <ListRow
        icon="person-outline"
        title="Personal Information"
        subtitle="Name, section, mobile, photo"
        onPress={() => router.push(`/${role}/account-personal`)}
      />
      <ListRow
        icon="lock-closed-outline"
        title="Password"
        subtitle="Change with email OTP"
        onPress={() => router.push(`/${role}/account-password`)}
      />
      <ListRow
        icon="shield-checkmark-outline"
        title="Privacy Policy"
        subtitle="Read how data is used"
        onPress={() => router.push(`/${role}/account-privacy`)}
      />
      <ListRow
        icon="information-circle-outline"
        title="About Application"
        subtitle={`STUDIA Mobile v${Constants.expoConfig?.version ?? "1.0.0"}`}
        onPress={() => router.push(`/${role}/account-about`)}
      />
      <Pressable
        onPress={() => setConfirmingLogout(true)}
        style={s.logoutCard}
        accessibilityRole="button"
        accessibilityLabel="Log out"
      >
        <View style={s.logoutIcon}>
          <Icon name="log-out-outline" size="lg" color={C.red} />
        </View>
        <Text style={s.logoutText}>Log out</Text>
      </Pressable>

      <ConfirmDialog
        visible={confirmingLogout}
        title="Log out?"
        message="You'll need to sign in again to access your account."
        icon="log-out-outline"
        confirmLabel="Log out"
        onConfirm={logout}
        onCancel={() => setConfirmingLogout(false)}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  profileCard: { flexDirection: "row", alignItems: "center", gap: SPACE.lg },
  avatarRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: OVERLAY.divider },
  profileText: { flex: 1, gap: 2 },
  profileName: { color: C.white, fontSize: 19, lineHeight: 26, fontFamily: FONT.bold, letterSpacing: -0.2 },
  profileEmail: { color: OVERLAY.textSoft, fontSize: 12.5, lineHeight: 18, fontFamily: FONT.regular },
  roleTag: {
    alignSelf: "flex-start",
    marginTop: SPACE.xs + 2,
    paddingHorizontal: SPACE.md,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: OVERLAY.soft,
    borderWidth: 1,
    borderColor: OVERLAY.border,
  },
  roleTagText: { color: C.white, fontSize: 11, lineHeight: 16, fontFamily: FONT.semibold },
  logoutCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.md,
    backgroundColor: C.white,
    borderRadius: RADIUS.xl,
    padding: SPACE.lg - 2,
    borderWidth: 1,
    borderColor: C.redTint,
    ...SHADOW.card,
  },
  logoutIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: C.redTint,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutText: { color: C.red, fontSize: 15, fontFamily: FONT.bold },
});
