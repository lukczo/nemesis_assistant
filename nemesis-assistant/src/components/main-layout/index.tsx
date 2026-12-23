import { ReactNode } from "react";
import clsx from "clsx";
import cls from "./index.module.css";

interface MainLayoutProps {
  top?: ReactNode;
  main: ReactNode;
  bottom?: ReactNode;
  compact?: boolean;
}

export const MainLayout = (p: MainLayoutProps) => {
  return (
    <div className={clsx(cls.container, p.compact && cls.compact)}>
      <div className={cls.top}>{p.top}</div>
      <main className={cls.main}>{p.main}</main>
      <div className={cls.bottom}>{p.bottom}</div>
    </div>
  );
};
