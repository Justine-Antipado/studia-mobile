// app-list.tsx — the ONE virtualized list. Every screen list goes through this instead of
// mapping an array inside a ScrollView, so the tuning (window size, batch size, recycling,
// pull-to-refresh, the row gap) is decided once.
//
// Why a wrapper: FlatList is only as fast as its props. An inline renderItem, separator or
// contentContainerStyle is a new value on every render, which re-renders every visible row and
// makes React.memo on the row components pointless. Here those props are module-level constants
// and the caller passes `renderRow`, which it wraps in its own useCallback.
//
// Pull-to-refresh is NOT a prop of this list: it comes from Screen through pull-to-refresh.tsx,
// so there is one spinner, one look, one place it is pulled from.
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactElement,
} from "react";
import { FlatList, Platform, StyleSheet, View, type ListRenderItemInfo } from "react-native";

import {
  refreshControlFor,
  useScreenPullToRefresh,
} from "@/shared/components/ui/pull-to-refresh";
import { SPACE } from "@/shared/constants/tokens";

type Identifiable = { id: string };

/**
 * Extra bottom padding for the list's scroll content, set by Screen's `listToBottom`. The list
 * then runs to the screen's bottom edge (rows scroll under the gesture bar instead of being cut
 * off above an empty strip) and the last row can still scroll clear of the home indicator.
 */
const ListBottomInsetContext = createContext(0);
/** Set by Screen only. */
export const ListBottomInsetProvider = ListBottomInsetContext.Provider;

type Props<T extends Identifiable> = {
  data: readonly T[];
  /** Wrap this in useCallback in the calling screen, or the rows re-render on every keystroke. */
  renderRow: (item: T) => ReactElement | null;
  /** Pagination: called once per end-of-list; the hook decides whether another page exists. */
  onEndReached?: () => void;
  header?: ReactElement | null;
  footer?: ReactElement | null;
  /** Only when every row really is this tall — it enables getItemLayout (no measuring pass). */
  rowHeight?: number;
  horizontal?: boolean;
  /** Bump this to jump to the last row once the new content is laid out (a just-posted comment). */
  scrollToEndSignal?: number;
};

const Separator = memo(function Separator() {
  return <View style={s.gap} />;
});

function AppListInner<T extends Identifiable>({
  data,
  renderRow,
  onEndReached,
  header,
  footer,
  rowHeight,
  horizontal = false,
  scrollToEndSignal = 0,
}: Props<T>) {
  // Pull-to-refresh is never declared here: the screen declares it on Screen, which hands the
  // one RefreshControl down. That keeps every spinner identical and anchored under the header.
  const pull = useScreenPullToRefresh();
  const bottomInset = useContext(ListBottomInsetContext);
  const contentStyle = useMemo(
    () =>
      horizontal
        ? s.horizontalContent
        : bottomInset
          ? [s.content, { paddingBottom: SPACE.xl + bottomInset }]
          : s.content,
    [horizontal, bottomInset],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<T>) => renderRow(item),
    [renderRow],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<T> | null | undefined, index: number) => ({
      length: (rowHeight ?? 0) + SPACE.md,
      offset: ((rowHeight ?? 0) + SPACE.md) * index,
      index,
    }),
    [rowHeight],
  );

  const listRef = useRef<FlatList<T>>(null);
  // The row arrives after the refetch, so the jump waits for the content to change size.
  const jumpPending = useRef(false);
  useEffect(() => {
    if (scrollToEndSignal) jumpPending.current = true;
  }, [scrollToEndSignal]);
  const onContentSizeChange = useCallback(() => {
    if (!jumpPending.current) return;
    jumpPending.current = false;
    listRef.current?.scrollToEnd({ animated: true });
  }, []);

  const list = (
    <FlatList
      ref={listRef}
      onContentSizeChange={onContentSizeChange}
      data={data as T[]}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      horizontal={horizontal}
      ItemSeparatorComponent={Separator}
      ListHeaderComponent={header ?? undefined}
      ListFooterComponent={footer ?? undefined}
      contentContainerStyle={contentStyle}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={horizontal ? undefined : refreshControlFor(pull)}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.4}
      getItemLayout={rowHeight ? getItemLayout : undefined}
      // Enough to fill a tall phone without rendering a whole class roster up front.
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={7}
      updateCellsBatchingPeriod={50}
      // Android has a long-standing bug where this incorrectly clips/drops rows near the
      // viewport edge once a list is long enough to actually scroll (short lists like Classes
      // never show it). iOS doesn't have the bug, so it keeps the memory win.
      removeClippedSubviews={Platform.OS === "ios"}
    />
  );
  // The bleed lives on a wrapper, not on FlatList's own `style` (react-native-web applies that to
  // two nested elements, which would double the negative margin).
  return horizontal ? list : <View style={s.bleed}>{list}</View>;
}

const SHADOW_ROOM = SPACE.lg;

const keyExtractor = (item: Identifiable) => item.id;

/** Generic components lose their type parameter through memo(), so the cast restores it. */
export const AppList = memo(AppListInner) as typeof AppListInner;

const s = StyleSheet.create({
  gap: { height: SPACE.md, width: SPACE.md },
  // A list clips whatever it draws outside its own bounds, and card / button shadows reach past
  // the card edge, so at the exact content width they were cut off into a hard-edged rectangle
  // (the "ghost shadow" behind Join Class). The list is widened by SHADOW_ROOM on each side and
  // its content padded back by the same amount, so the layout is unchanged and the shadows fit.
  bleed: { flex: 1, marginHorizontal: -SHADOW_ROOM },
  content: { paddingBottom: SPACE.xl, flexGrow: 1, paddingHorizontal: SHADOW_ROOM },
  horizontalContent: { paddingRight: SPACE.lg },
});
