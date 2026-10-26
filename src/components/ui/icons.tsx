import Svg, { Path } from "react-native-svg";

type IconProps = { size?: number; color: string };

/** Points toward the reading direction: right in LTR, left in RTL. */
export function ArrowForwardIcon({
  size = 20,
  color,
  rtl,
}: IconProps & { rtl: boolean }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={rtl ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      <Path
        d="M4.5 12h15M13.5 6l6 6-6 6"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CheckIcon({ size = 14, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
