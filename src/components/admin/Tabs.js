"use client";
import { useLanguage } from "../ui/Language";

export default function Tabs({ activeTab, onChange, tabs }) {
  const { t: tr } = useLanguage();

  return (
    <div aria-label={tr("Secciones del editor")} className="admin-tabs" role="tablist">
      {tabs.map((tab, index) => (
        <button
          aria-controls={`admin-tab-panel-${tab.id}`}
          aria-selected={activeTab === tab.id}
          className="admin-tabs__button"
          id={`admin-tab-${tab.id}`}
          key={tab.id}
          onClick={() => onChange(tab.id)}
          tabIndex={activeTab === tab.id ? 0 : -1}
          onKeyDown={(event) => {
            const next = {
              ArrowRight: (index + 1) % tabs.length,
              ArrowLeft: (index - 1 + tabs.length) % tabs.length,
              Home: 0,
              End: tabs.length - 1,
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
            onChange(tabs[next].id);
          }}
          role="tab"
          type="button"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
