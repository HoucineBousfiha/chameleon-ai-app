import Svg, { Path } from "react-native-svg";

type IconProps = { size?: number; color: string };

/** A 24-unit line icon: rounded strokes, no fill. */
function LineIcon({
  size = 20,
  color,
  d,
  strokeWidth = 2,
  mirrored = false,
}: IconProps & { d: string; strokeWidth?: number; mirrored?: boolean }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={mirrored ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      <Path
        d={d}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Points toward the reading direction: right in LTR, left in RTL. */
export function ArrowForwardIcon({
  rtl,
  ...props
}: IconProps & { rtl: boolean }) {
  return (
    <LineIcon
      {...props}
      d="M4.5 12h15M13.5 6l6 6-6 6"
      strokeWidth={2.2}
      mirrored={rtl}
    />
  );
}

/** Points back against the reading direction: left in LTR, right in RTL. */
export function ChevronBackIcon({
  rtl,
  ...props
}: IconProps & { rtl: boolean }) {
  return (
    <LineIcon {...props} d="M15 5l-7 7 7 7" strokeWidth={2.4} mirrored={rtl} />
  );
}

/** Points forward in the reading direction: right in LTR, left in RTL. */
export function ChevronForwardIcon({
  rtl,
  ...props
}: IconProps & { rtl: boolean }) {
  return (
    <LineIcon {...props} d="M9 5l7 7-7 7" strokeWidth={2.2} mirrored={rtl} />
  );
}

export function CheckIcon({ size = 14, ...props }: IconProps) {
  return (
    <LineIcon
      size={size}
      {...props}
      d="M5 12.5l4.5 4.5L19 7.5"
      strokeWidth={3}
    />
  );
}

export function PhoneIcon(props: IconProps) {
  return (
    <LineIcon
      {...props}
      d="M8.5 2.75h7a2 2 0 0 1 2 2v14.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V4.75a2 2 0 0 1 2-2zM10.75 18h2.5"
    />
  );
}

export function LockIcon(props: IconProps) {
  return (
    <LineIcon
      {...props}
      d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5M6 10.5h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM12 14.5v2"
    />
  );
}

export function FingerprintIcon(props: IconProps) {
  return (
    <LineIcon
      {...props}
      d="M5.5 10.5a6.5 6.5 0 0 1 13 0v1.5M5.6 14.5c.3-1 .4-2 .4-3M8.75 19.5c.75-1.5 1.25-3.4 1.25-5.5v-2.5a2 2 0 0 1 4 0V14c0 2.6-.6 4.9-1.75 6.75M18.2 15.5c-.2 1.4-.6 2.7-1.2 3.9"
    />
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <LineIcon
      {...props}
      d="M12 3l7 2.75v5.5c0 4.4-2.9 8.1-7 9.75-4.1-1.65-7-5.35-7-9.75v-5.5L12 3zM12 8.5v4M12 15.75v.25"
    />
  );
}
