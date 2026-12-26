"use client";

import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { LazyMotion, MotionConfig } from "motion/react";
import { useEffect, type ReactNode } from "react";
import { unlockAudio } from "@/director/audio";
import { ToastProvider } from "@/ui/toast";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!convexUrl) {
  throw new Error("Missing environment variable `NEXT_PUBLIC_CONVEX_URL`.");
}
const convex = new ConvexReactClient(convexUrl);

const loadFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

export function Providers({ children }: { children: ReactNode }) {
  // Browsers only let sound start from a gesture. Any first one will do.
  useEffect(() => {
    const events = ["pointerdown", "keydown"] as const;
    const unlock = () => {
      unlockAudio();
      events.forEach((name) => window.removeEventListener(name, unlock));
    };
    events.forEach((name) => window.addEventListener(name, unlock));
    return () => events.forEach((name) => window.removeEventListener(name, unlock));
  }, []);

  return (
    <ConvexAuthProvider client={convex}>
      <LazyMotion features={loadFeatures} strict>
        <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 320, damping: 30 }}>
          <ToastProvider>{children}</ToastProvider>
        </MotionConfig>
      </LazyMotion>
    </ConvexAuthProvider>
  );
}
