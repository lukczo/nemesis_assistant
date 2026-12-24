import { useTranslation } from "react-i18next";
import cls from "./index.module.css";

type ListProps = {
  items: string[];
  progressId: string;
  checkedItems: string[];
  onCheck: (items: string[]) => void;
};

export function List({ items, progressId, checkedItems, onCheck }: ListProps) {
  const { t } = useTranslation();
  const checkedCount = items.filter((item) => checkedItems.includes(item)).length;
  const complete = checkedCount === items.length;

  return (
    <section className={cls.panel} aria-labelledby={`${progressId}-title`}>
      <header className={cls.header}>
        <h2 id={`${progressId}-title`}>{t("setupFlow.checklist")}</h2>
        <span id={progressId} className={cls.progress} role="status" data-complete={complete}>
          {t("setupFlow.checklistProgress", { checked: checkedCount, total: items.length })}
        </span>
      </header>
      <ul className={cls.list} role="list">
        {items.map((item) => (
          <li key={item}>
            <label className={cls.item}>
              <input
                type="checkbox"
                checked={checkedItems.includes(item)}
                onChange={(event) => {
                  onCheck(event.currentTarget.checked
                    ? [...checkedItems, item]
                    : checkedItems.filter((checkedItem) => checkedItem !== item));
                }}
              />
              <span>{t(item)}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
