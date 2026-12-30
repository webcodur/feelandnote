"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Mascot from "@/components/shared/mascots/Mascot";
import { DEV_GAMES_SWITCH } from "@/constants/rest-games";

function saveSwitch(on: boolean) {
  document.cookie = `${DEV_GAMES_SWITCH.cookie}=${on ? 1 : 0}; path=/; max-age=${DEV_GAMES_SWITCH.maxAgeSec}; samesite=lax`;
}

/** 쉼터 사자 그림에 숨긴 스위치. 연달아 누르면 미공개 게임이 나타나거나 사라진다. */
export default function DevGamesSwitch({ on }: { on: boolean }) {
  const t = useTranslations("rest.arena");
  const router = useRouter();
  const taps = useRef({ count: 0, at: 0 });

  const tap = () => {
    const now = Date.now();
    const count = now - taps.current.at < DEV_GAMES_SWITCH.gapMs ? taps.current.count + 1 : 1;
    taps.current = { count, at: now };
    if (count < DEV_GAMES_SWITCH.taps) return;
    taps.current = { count: 0, at: 0 };
    saveSwitch(!on);
    router.refresh();
  };

  return (
    <span onClick={tap} className="relative shrink-0 touch-manipulation select-none hover:brightness-110 active:scale-95">
      <Mascot kind="lion" size={144} className="max-[480px]:!w-28" />
      {on && <span className="absolute inset-x-0 top-full text-center text-xs text-text-secondary">{t("inDevelopment")}</span>}
    </span>
  );
}
