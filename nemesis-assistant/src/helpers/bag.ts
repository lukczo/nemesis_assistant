import { useCallback, useState } from "react";
import { NightStalker, NightStalkerPool } from "../shared-types";
import { useGlobalState, useGameStore } from "../store/game-store";

const substractFromBag = (
  bag: NightStalkerPool,
  tokenToRemove: NightStalker | null
) => {
  if (!tokenToRemove) return bag;

  const toRemoveIdx = bag.indexOf(tokenToRemove);

  bag.splice(toRemoveIdx, 1);
  return bag;
};

export const useDrawFromBag = (substractFromPool: boolean) => {
  const [bag] = useGlobalState("bag");
  const [unleashedStalkers] = useGlobalState("unleashedStalkers");
  const updateGame = useGameStore((state) => state.updateGame);
  const [drawnStalker, setDrawnStalker] = useState<NightStalker | null>(null);

  return useCallback(() => {
    const bagCopy: NightStalkerPool = [...bag];

    if (bagCopy.length === 0) {
      return null;
    }

    const randomIndex = Math.floor(Math.random() * bagCopy.length);
    const randomNightStalker = bagCopy[randomIndex];

    if (substractFromPool && randomNightStalker !== null) {
      updateGame({ bag: substractFromBag(bagCopy, randomNightStalker), unleashedStalkers: [...unleashedStalkers, randomNightStalker] });
    }

    setDrawnStalker(randomNightStalker);

    return drawnStalker;
  }, [bag, drawnStalker, updateGame, substractFromPool, unleashedStalkers]);
};

export const useAddToBag = () => {
  const [bag, setBag] = useGlobalState("bag");

  return useCallback(
    (stalker: NightStalker) => {
      setBag([...bag, stalker]);
    },
    [bag, setBag]
  );
};

export const useKillStalker = () => {
  const [unleashedStalkers, setUnleashedStalkers] =
    useGlobalState("unleashedStalkers");

  return useCallback(
    (stalkerToKill: NightStalker) => {
      const unleashedStalkersCopy: NightStalkerPool = [...unleashedStalkers];

      if (unleashedStalkers.length === 0) {
        return null;
      }

      const stalkersUpdated = substractFromBag(
        unleashedStalkersCopy,
        stalkerToKill
      );

      setUnleashedStalkers(stalkersUpdated);
    },
    [unleashedStalkers, setUnleashedStalkers]
  );
};
