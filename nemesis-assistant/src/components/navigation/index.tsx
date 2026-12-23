import { Link } from "react-router-dom";
import { useGlobalState } from "../../store/game-store";
import cls from "./index.module.css";
import { Button } from "../button";
import { useTranslation } from "react-i18next";

export const Navigation = () => {
  const [language, setLanguage] = useGlobalState("language");
  const { t } = useTranslation();

  return (
    <div className={cls.container}>
      <Button>
        <Link to={"/home"}>{t("home")}</Link>
      </Button>
      <Button>
        <Link to={"/"}>{t("play")}</Link>
      </Button>
      <Button
        onClick={() =>
          setLanguage(language === "english" ? "polish" : "english")
        }
      >
        {t("change_language")}
      </Button>
    </div>
  );
};
