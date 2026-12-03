"use client";

import { useState, useSyncExternalStore } from "react";
import { OnboardingFlow } from "./OnboardingFlow";
import { WelcomeScreen } from "./WelcomeScreen";

const COMPLETED_KEY = "ai-cafe-finder-onboarding-completed";

type VisitStatus = "checking" | "new" | "complete";
type Screen = "welcome" | "onboarding" | "complete";

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function getVisitStatus(): VisitStatus {
  return window.localStorage.getItem(COMPLETED_KEY) === "true"
    ? "complete"
    : "new";
}

function getServerVisitStatus(): VisitStatus {
  return "checking";
}

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const visitStatus = useSyncExternalStore(
    subscribeToStorage,
    getVisitStatus,
    getServerVisitStatus,
  );
  const [screen, setScreen] = useState<Screen>("welcome");

  function completeOnboarding() {
    window.localStorage.setItem(COMPLETED_KEY, "true");
    setScreen("complete");
  }

  if (visitStatus === "checking") {
    return (
      <main
        aria-label="Đang tải cà phuê"
        aria-live="polite"
        className="flex min-h-dvh items-center justify-center bg-[#F7F6F2] text-sm text-[#65625E]"
        role="status"
      >
        <span className="mr-3 size-4 animate-spin rounded-full border-2 border-[#D7D4CE] border-t-[#542C2D] motion-reduce:animate-none" />
        Đang chuẩn bị góc cà phê cho bạn...
      </main>
    );
  }

  if (visitStatus === "complete" || screen === "complete") {
    return children;
  }

  if (screen === "onboarding") {
    return (
      <OnboardingFlow
        onBackToWelcome={() => setScreen("welcome")}
        onComplete={completeOnboarding}
      />
    );
  }

  return <WelcomeScreen onGetStarted={() => setScreen("onboarding")} />;
}
