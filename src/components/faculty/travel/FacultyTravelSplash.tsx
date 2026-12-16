"use client";

import { FacultyHouse } from "@/components/brand/splash/FacultyHouse";
import { SplashFrame } from "@/components/brand/splash/SplashFrame";
import { HOUSE_ANGLE, SplashStage } from "@/components/brand/splash/SplashStage";
import { travelTexts, type Travel } from "@/lib/faculty/travel";

interface FacultyTravelSplashProps {
  travel: Travel;
  /** The cat is home: door lit, "Bienvenue à …". */
  arrived: boolean;
  /** Skipped or reduced motion: still scene at the destination door. */
  still: boolean;
  closing: boolean;
  onSkip: () => void;
}

/**
 * Full-screen night sky above every page while the next faculty loads (decision J2): the planet
 * with the faculty left (left house) and the faculty opened (right house), the cat walking
 * between them. Click, tap or Escape skips (decision J3).
 */
export function FacultyTravelSplash({ travel, arrived, still, closing, onSkip }: FacultyTravelSplashProps) {
  const texts = travelTexts(travel);
  return (
    <SplashFrame
      label="Changement de faculté"
      texts={{ main: arrived ? texts.arrived : texts.walking, detail: texts.detail }}
      arrived={arrived}
      still={still}
      closing={closing}
      onSkip={onSkip}
    >
      <SplashStage>
        <FacultyHouse angle={-HOUSE_ANGLE} faculty={travel.from} destination={false} />
        <FacultyHouse angle={HOUSE_ANGLE} faculty={travel.to} destination />
      </SplashStage>
    </SplashFrame>
  );
}
