import React from "react";
import { AbsoluteFill, Composition, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";

// The hero phone's screen, as a silent loop: the customer's quote → they accept →
// the invoice is paid → the crew member's pay. The phone frame and status bar
// are drawn by the page; this is only what's on the glass.
const W = 780, H = 1526, FPS = 30, LEN = 12 * FPS;
const APP = "#09090b";
const ease = Easing.bezier(0.32, 0.72, 0, 1); // iOS-like push

// Screens and when each one is pushed in (frame), in order.
const T = [0, 96, 192, 282];
const PUSH = 16;

const Tap: React.FC<{ x: number; y: number; at: number }> = ({ x, y, at }) => {
  const f = useCurrentFrame() - at;
  if (f < 0 || f > 22) return null;
  const s = interpolate(f, [0, 6, 22], [0.6, 1, 1.5]);
  const o = interpolate(f, [0, 4, 12, 22], [0, 0.55, 0.4, 0]);
  return <div style={{ position: "absolute", left: x - 44, top: y - 44, width: 88, height: 88, borderRadius: 99, background: "rgba(255,255,255,.9)", opacity: o, transform: `scale(${s})` }} />;
};

const Screen: React.FC<{ i: number; children: React.ReactNode }> = ({ i, children }) => {
  const f = useCurrentFrame();
  const start = T[i], next = T[i + 1] ?? LEN + 999;
  // in: slide from the right; out: slide 30% left and dim, like a navigation push.
  const inX = i === 0 ? 0 : interpolate(f, [start, start + PUSH], [W, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const outX = interpolate(f, [next, next + PUSH], [0, -W * 0.3], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const dim = interpolate(f, [next, next + PUSH], [0, 0.5], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (f < start - 1 || f > next + PUSH + 1) return null;
  return (
    <AbsoluteFill style={{ background: APP, transform: `translateX(${inX + outX}px)`, boxShadow: i > 0 ? "-20px 0 40px rgba(0,0,0,.45)" : undefined }}>
      {children}
      <AbsoluteFill style={{ background: "#000", opacity: dim }} />
    </AbsoluteFill>
  );
};

// A frag (a cropped card) placed on the app background below the status bar.
const Frag: React.FC<{ src: string; width: number; top: number }> = ({ src, width, top }) => (
  <Img src={staticFile(src)} style={{ position: "absolute", left: (W - width) / 2, top, width }} />
);

export const HeroScreen: React.FC = () => {
  const f = useCurrentFrame();
  // The pay screen eases in slightly, so the last beat isn't static.
  const payZoom = interpolate(f, [T[3], LEN], [1, 1.035], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // Last half second: dip to the app background, then bring the quote back,
  // so the loop is seamless without two busy screens overlapping.
  const dip = interpolate(f, [LEN - 18, LEN - 10, LEN - 9], [0, 1, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const loopFade = interpolate(f, [LEN - 9, LEN], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const paidZoom = interpolate(f, [T[2], T[3] + PUSH], [1, 1.06], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // "Paid in full" card lifts in after the push.
  const paidIn = interpolate(f, [T[2] + 10, T[2] + 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ background: APP }}>
      <Screen i={0}>
        <Img src={staticFile("quote-phone.webp")} style={{ width: W, height: H }} />
        <Tap x={W / 2} y={1457} at={66} />
      </Screen>
      <Screen i={1}>
        <Frag src="accept.webp" width={700} top={130} />
        <Tap x={W / 2} y={ACCEPT_Y} at={160} />
      </Screen>
      <Screen i={2}>
        {/* The receipt, centred, with a soft lower edge and a slow push-in. */}
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: paidIn, transform: `translateY(${(1 - paidIn) * 40}px) scale(${paidZoom})` }}>
          <Img src={staticFile("paid-top.webp")} style={{ width: 690, marginTop: 40, WebkitMaskImage: "linear-gradient(to bottom, #000 94%, transparent)", maskImage: "linear-gradient(to bottom, #000 94%, transparent)" }} />
        </AbsoluteFill>
      </Screen>
      <Screen i={3}>
        <Img src={staticFile("crew-today.webp")} style={{ width: W, height: H, transform: `scale(${payZoom})`, transformOrigin: "30% 22%" }} />
      </Screen>
      <AbsoluteFill style={{ background: APP, opacity: dip }} />
      <AbsoluteFill style={{ opacity: loopFade }}>
        <Img src={staticFile("quote-phone.webp")} style={{ width: W, height: H }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
const ACCEPT_Y = 130 + Math.round(548 * (700 / 948));

export const HeroComposition: React.FC = () => (
  <Composition id="HeroScreen" component={HeroScreen} durationInFrames={LEN} fps={FPS} width={W} height={H} />
);
