import { useState } from "react";
import { Menu, X } from "lucide-react";
import type { AppView } from "../types";

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewChat: () => void;
  openRecordCount: number;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: "support", label: "Support" },
  { id: "catalog", label: "Catalog" },
  { id: "policies", label: "Policies" },
  { id: "enquiries", label: "Enquiries" },
];

export function Header({
  activeView,
  onSelectView,
  onNewChat,
  openRecordCount,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: AppView) => {
    onSelectView(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E5E5E2]">
      <div className="max-w-[1380px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav("support")}
          className="font-display text-2xl font-semibold tracking-tight text-[#141416] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Style Hub
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-8 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const showCount = item.id === "enquiries" && openRecordCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? "text-[#141416]"
                    : "text-[#5C5C63] hover:text-[#141416]"
                }`}
              >
                <span>
                  {item.label}
                  {showCount ? (
                    <span className="ml-1.5 font-mono text-xs tabular-nums text-[#1E3A5F]">
                      {openRecordCount}
                    </span>
                  ) : null}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#141416] transition-opacity ${
                    isActive ? "opacity-100" : "opacity-0"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              setMobileOpen(false);
            }}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Chat
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#141416] hover:bg-[#F4F4F2] rounded-md transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5E5E2] bg-white px-5 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const showCount = item.id === "enquiries" && openRecordCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-md transition-colors flex items-center justify-between cursor-pointer ${
                  isActive
                    ? "bg-[#F4F4F2] text-[#141416]"
                    : "text-[#5C5C63] hover:bg-[#F8F8F7] hover:text-[#141416]"
                }`}
              >
                <span>{item.label}</span>
                {showCount ? (
                  <span className="font-mono text-xs tabular-nums text-[#1E3A5F]">
                    {openRecordCount}
                  </span>
                ) : null}
              </button>
            );
          })}
          <div className="pt-2 border-t border-[#E5E5E2] mt-2">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                setMobileOpen(false);
              }}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#141416] rounded-md hover:bg-[#1E3A5F] transition-colors cursor-pointer"
            >
              New Chat
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
