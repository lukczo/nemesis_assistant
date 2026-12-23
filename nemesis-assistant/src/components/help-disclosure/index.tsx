import { useId, useState } from "react";
import type { ReactNode } from "react";
import cls from "./index.module.css";

type Props = {
  title: ReactNode;
  label?: string;
  children: ReactNode;
};

export const HelpDisclosure = ({ title, label, children }: Props) => {
  const [expanded, setExpanded] = useState(false);
  const helpId = useId();

  return (
    <>
      <h3 className={cls.heading}>
        <button
          type="button"
          className={cls.helpToggle}
          aria-label={label}
          aria-expanded={expanded}
          aria-controls={helpId}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{title}</span>
          <span className={cls.infoIcon} aria-hidden="true">i</span>
        </button>
      </h3>
      <div className={cls.helpText} id={helpId} hidden={!expanded}>{children}</div>
    </>
  );
};
