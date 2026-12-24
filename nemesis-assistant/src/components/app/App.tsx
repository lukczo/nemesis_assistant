import { Outlet } from "react-router-dom";
import i18n from "../../i18n";
import { useGlobalState } from "../../store/game-store";
import { useEffect, PropsWithChildren } from "react";
import { QuickSettings } from "../navigation";
import cls from "./App.module.css";

const LanguageProvider = (children: PropsWithChildren) => {
  const [language] = useGlobalState("language");

  useEffect(() => {
    i18n.changeLanguage(language);
    document.documentElement.lang = language === "polish" ? "pl" : "en";
  }, [language]);

  return <>{children.children}</>;
};

function App() {
  return (
    <LanguageProvider>
      <div className={cls.app}>
        <QuickSettings />
        <div className={cls.content}>
          <Outlet />
        </div>
      </div>
    </LanguageProvider>
  );
}

export default App;
