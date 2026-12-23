import { useTranslation } from "react-i18next";

import { useNavigate } from "react-router-dom";
import { useGameStore } from "../../../store/game-store";
import { Button } from "../../button";
import { Navigation } from "../../navigation";

export const HomePage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gameStage = useGameStore((state) => state.gameStage);
  const resetGame = useGameStore((state) => state.resetGame);
  return (
    <>
      <Navigation />
      <p>{t("translated_paragraph")}</p>
      {gameStage !== "start" && (
        <div>
          <Button onClick={() => navigate("/")}>{t("resume_game")}</Button>
          <Button onClick={() => {
            if (window.confirm(t("new_game_confirm") || "")) {
              resetGame();
              navigate("/");
            }
          }}>{t("new_game")}</Button>
        </div>
      )}
    </>
  );
};
