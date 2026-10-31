import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Typing never happens out of sight. A screen's scroll view (this one)
// knows how tall its bottom bar is (KeyboardStickyFooter reports it) and
// where the keyboard is; when a field is focused, and each time the person
// types after scrolling away, it glides the field back to just above the
// bar. A field already in view doesn't move.

type KeyboardAware = {
  /** Brings the focused field into view, above the keyboard and the bar. */
  reveal: () => void;
  setFooterHeight: (height: number) => void;
};

const Context = createContext<KeyboardAware | null>(null);
const NOOP = () => {};

/** For text fields: call on focus and on each change. */
export function useRevealInput(): () => void {
  return useContext(Context)?.reveal ?? NOOP;
}

/** For the bottom bar: reports its height. */
export function useReportFooterHeight(): (height: number) => void {
  return useContext(Context)?.setFooterHeight ?? NOOP;
}

/** Space between the field and the bar (or the screen's top). */
const GAP = 16;

export function KeyboardAwareScrollView({
  children,
  onScroll,
  ...props
}: ScrollViewProps & { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const footer = useRef(0);
  const keyboardOpen = useRef(false);
  const frame = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);

  const reveal = useCallback(() => {
    if (!keyboardOpen.current) return;
    // Once per frame, however fast the person types.
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const input = TextInput.State.currentlyFocusedInput();
      const view = scroll.current;
      if (!input || !view) return;
      view.measureInWindow((_vx, viewTop) => {
        input.measureInWindow((_x, y, _w, h) => {
          const keyboardTop =
            Keyboard.metrics()?.screenY ?? Dimensions.get("window").height;
          // The bar's padding under its buttons is behind the keyboard.
          const barTop = keyboardTop - Math.max(0, footer.current - insets.bottom);
          const bottomLimit = barTop - GAP;
          const topLimit = viewTop + GAP;
          let delta = 0;
          if (y + h > bottomLimit) delta = y + h - bottomLimit;
          else if (y < topLimit) delta = y - topLimit;
          if (Math.abs(delta) < 2) return;
          view.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
        });
      });
    });
  }, [insets.bottom]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      keyboardOpen.current = true;
      reveal();
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboardOpen.current = false;
    });
    return () => {
      show.remove();
      hide.remove();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [reveal]);

  const setFooterHeight = useCallback((height: number) => {
    footer.current = height;
  }, []);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
    onScroll?.(event);
  };

  return (
    <Context.Provider value={{ reveal, setFooterHeight }}>
      <ScrollView
        ref={scroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // iOS makes room for the keyboard by itself.
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        {...props}
        onScroll={handleScroll}
      >
        {children}
        {Platform.OS === "android" ? <KeyboardSpace /> : null}
      </ScrollView>
    </Context.Provider>
  );
}

/** Android draws under the keyboard: room to scroll the last field above it. */
function KeyboardSpace() {
  const keyboard = useAnimatedKeyboard();
  const style = useAnimatedStyle(() => ({ height: keyboard.height.value }));
  return <Animated.View style={style} />;
}
