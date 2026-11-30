// file-viewer-screen.tsx — G7: opens an uploaded material, attachment or submission INSIDE the app,
// with no download step.
//
// What renders where (see logic/viewer-html.ts for the pages themselves):
//   image        -> AppImage
//   pdf          -> WebView (iOS natively; Android through pdf.js, since its WebView has no PDF renderer)
//   doc / slide  -> WebView with the Office web viewer
//   video        -> WebView with an HTML5 player
// If a viewer fails (offline, file too large for the Office viewer, unsupported codec) the screen
// falls back to a card that opens the file in the in-app browser. The header button does the same
// on demand.
import * as WebBrowser from "expo-web-browser";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import type { Role } from "@/core/types/role";
import { useFile } from "@/features/shared-screens/hooks/use-file";
import type { ViewableFile } from "@/features/shared-screens/data/file-repository";
import { viewerSource, type ViewerMessage } from "@/features/shared-screens/logic/viewer-html";
import { ActionButton, AppImage, Icon, IconTile, ListState, PageTitle, useToast } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { useRouteIds } from "@/core/logic/route-params";
import { C } from "@/shared/constants/studia-colors";
import { HIT_SLOP, RADIUS, SPACE, TYPE } from "@/shared/constants/tokens";
import { useSafeBack } from "@/shared/hooks/use-safe-back";
import { formatFileSize } from "@/shared/utils/file";

export function FileViewerScreen({ role }: { role: Role }) {
  const { fileId } = useRouteIds("fileId");
  const goBack = useSafeBack(`/${role}/home`);
  const toast = useToast();
  const { data: file, loading, error, refetch } = useFile(fileId);
  const [opening, setOpening] = useState(false);

  const openExternally = useCallback(
    async (url: string) => {
      setOpening(true);
      try {
        await WebBrowser.openBrowserAsync(url, {
          toolbarColor: C.primaryDark,
          controlsColor: C.white,
          enableDefaultShareMenuItem: false,
        });
      } catch {
        toast.show("This file could not be opened on this device.", { tone: "red" });
      } finally {
        setOpening(false);
      }
    },
    [toast],
  );

  const viewer = useMemo(() => (file ? viewerSource(file, Platform.OS) : null), [file]);

  return (
    <Screen role={role} scroll={viewer?.kind === "image"} scope={`${role}/file-viewer`}>
      <PageTitle
        title={file?.name ?? "File"}
        onBack={goBack}
        trailing={
          file && viewer?.kind === "web" ? (
            <Pressable
              onPress={() => void openExternally(file.url)}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Open in browser"
              disabled={opening}
            >
              <Icon name="open-outline" size="md" color={C.muted} />
            </Pressable>
          ) : undefined
        }
      />
      <ListState
        loading={loading}
        error={error}
        empty={!loading && !file}
        onRetry={refetch}
        emptyIcon="document-outline"
        emptyTitle="File not found"
        emptyMessage="It may have been removed by the instructor."
      >
        {file ? (
          viewer?.kind === "image" ? (
            <AppImage source={{ uri: file.url }} contentFit="contain" aspectRatio={3 / 4} accessibilityLabel={file.name} />
          ) : viewer?.kind === "web" ? (
            <InlineViewer
              key={file.id}
              file={file}
              viewer={viewer}
              opening={opening}
              onOpenExternally={() => void openExternally(file.url)}
            />
          ) : (
            <Fallback file={file} opening={opening} onOpen={() => void openExternally(file.url)} />
          )
        ) : null}
      </ListState>
    </Screen>
  );
}

function InlineViewer({
  file,
  viewer,
  opening,
  onOpenExternally,
}: {
  file: ViewableFile;
  viewer: Extract<NonNullable<ReturnType<typeof viewerSource>>, { kind: "web" }>;
  opening: boolean;
  onOpenExternally: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data) as ViewerMessage;
      if (msg.error) setFailed(true);
      else if (msg.ready) setReady(true);
    } catch {
      /* not our message */
    }
  }, []);

  if (failed) {
    return (
      <Fallback
        file={file}
        opening={opening}
        onOpen={onOpenExternally}
        note="This file could not be shown here. You can still open it in the browser."
      />
    );
  }

  return (
    <View style={s.fill}>
      <WebView
        source={viewer.source}
        style={s.web}
        originWhitelist={["https://*", "about:*"]}
        javaScriptEnabled={viewer.scripted}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction
        setSupportMultipleWindows={false}
        setBuiltInZoomControls
        setDisplayZoomControls={false}
        // Only the viewer itself may load at the top level; a link inside a document never takes
        // over the screen. Frames inside the Office viewer are its own and load normally.
        onShouldStartLoadWithRequest={(req) => req.isTopFrame === false || viewer.allow(req.url)}
        onMessage={onMessage}
        onLoadEnd={() => {
          if (!viewer.waitForReady) setReady(true);
        }}
        onError={() => setFailed(true)}
        onHttpError={(e) => {
          if (e.nativeEvent.statusCode >= 400) setFailed(true);
        }}
        accessibilityLabel={file.name}
      />
      {!ready ? (
        <View style={s.loading} pointerEvents="none">
          <ActivityIndicator color={C.primary} />
          <Text style={TYPE.caption}>Opening document…</Text>
        </View>
      ) : null}
    </View>
  );
}

function Fallback({
  file,
  opening,
  onOpen,
  note = "This file opens in the in-app browser.",
}: {
  file: ViewableFile;
  opening: boolean;
  onOpen: () => void;
  note?: string;
}) {
  return (
    <View style={s.card}>
      <IconTile name="document-text-outline" size={56} />
      <Text style={[TYPE.h3, s.center]} numberOfLines={2}>
        {file.name}
      </Text>
      <Text style={[TYPE.muted, s.center]}>{`${file.extension.toUpperCase()} · ${formatFileSize(file.sizeBytes)}`}</Text>
      <Text style={[TYPE.caption, s.center]}>{note}</Text>
      <ActionButton label="Open document" icon="open-outline" loading={opening} onPress={onOpen} />
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, minHeight: 420, borderRadius: RADIUS.lg, overflow: "hidden", backgroundColor: C.surface },
  web: { flex: 1, backgroundColor: C.surface },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.sm,
    backgroundColor: C.surface,
  },
  card: { alignItems: "center", gap: SPACE.sm },
  center: { textAlign: "center" },
});

export const StudentFileViewer = () => <FileViewerScreen role="student" />;
export const InstructorFileViewer = () => <FileViewerScreen role="instructor" />;
