import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

/**
 * A short list of fixed-height rows, reordered by dragging each row's handle
 * (only the handle drags, so the page still scrolls). Rows move out of the
 * way as one is dragged; the new order is reported once, on release.
 * Screen readers can't drag: give rows "move up / down" actions instead.
 */
export function SortableList<T extends { id: string }>({
  items,
  rowHeight,
  gap = 0,
  rowClassName,
  renderRow,
  renderHandle,
  onReorder,
}: {
  items: readonly T[];
  /** Each row's height, without the gap. */
  rowHeight: number;
  /** Space between rows. */
  gap?: number;
  /** Classes for each row's box (holds the content and the handle). */
  rowClassName?: string;
  renderRow: (item: T, index: number) => ReactNode;
  /** What the person grabs (e.g. a ≡ icon). */
  renderHandle: (item: T) => ReactNode;
  onReorder: (ids: string[]) => void;
}) {
  const order = useSharedValue(items.map((item) => item.id));
  const activeId = useSharedValue<string | null>(null);
  const dragTop = useSharedValue(0);

  // Adds, deletes and saved orders replace the order being shown.
  const ids = items.map((item) => item.id).join(",");
  useEffect(() => {
    order.set(ids ? ids.split(",") : []);
  }, [ids, order]);

  return (
    <View
      style={{ height: Math.max(0, items.length * (rowHeight + gap) - gap) }}
    >
      {items.map((item, index) => (
        <SortableRow
          key={item.id}
          id={item.id}
          count={items.length}
          rowHeight={rowHeight}
          step={rowHeight + gap}
          className={rowClassName}
          order={order}
          activeId={activeId}
          dragTop={dragTop}
          handle={renderHandle(item)}
          onReorder={onReorder}
        >
          {renderRow(item, index)}
        </SortableRow>
      ))}
    </View>
  );
}

function SortableRow({
  id,
  count,
  rowHeight,
  step,
  className,
  order,
  activeId,
  dragTop,
  handle,
  onReorder,
  children,
}: {
  id: string;
  count: number;
  rowHeight: number;
  /** Distance from one row's top to the next. */
  step: number;
  className?: string;
  order: SharedValue<string[]>;
  activeId: SharedValue<string | null>;
  dragTop: SharedValue<number>;
  handle: ReactNode;
  onReorder: (ids: string[]) => void;
  children: ReactNode;
}) {
  const startTop = useSharedValue(0);

  const pan = usePanGesture({
    activeOffsetY: [-4, 4],
    onActivate: () => {
      "worklet";
      const top = order.get().indexOf(id) * step;
      startTop.set(top);
      dragTop.set(top);
      activeId.set(id);
    },
    onUpdate: (event) => {
      "worklet";
      if (activeId.get() !== id) return;
      const max = (count - 1) * step;
      const top = Math.min(
        max,
        Math.max(0, startTop.get() + event.translationY),
      );
      dragTop.set(top);
      // Swap places as soon as the row passes the middle of its neighbour.
      const current = order.get();
      const from = current.indexOf(id);
      const to = Math.round(top / step);
      if (to !== from && to >= 0 && to < current.length) {
        const next = current.slice();
        next.splice(from, 1);
        next.splice(to, 0, id);
        order.set(next);
      }
    },
    onFinalize: () => {
      "worklet";
      if (activeId.get() !== id) return;
      activeId.set(null);
      scheduleOnRN(onReorder, order.get().slice());
    },
  });

  const style = useAnimatedStyle(() => {
    const active = activeId.get() === id;
    const top = order.get().indexOf(id) * step;
    return {
      top: active ? dragTop.get() : withTiming(top, { duration: 180 }),
      zIndex: active ? 10 : 0,
      transform: [{ scale: withTiming(active ? 1.02 : 1, { duration: 120 }) }],
      opacity: withTiming(active ? 0.95 : 1, { duration: 120 }),
    };
  });

  return (
    <Animated.View
      style={[
        { position: "absolute", left: 0, right: 0, height: rowHeight },
        style,
      ]}
    >
      <View className={`flex-1 flex-row items-stretch ${className ?? ""}`}>
        <View className="flex-1">{children}</View>
        <GestureDetector gesture={pan}>
          <View className="justify-center">{handle}</View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}
