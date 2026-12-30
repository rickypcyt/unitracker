import ProfileButton from '@/features/profile/components/ProfileButton';
import {
  BookOpen,
  CheckCircle,
  Clock,
  Database,
  FolderKanban,
  History,
  Share2,
  UserRound,
  Download,
  Github,
  Info,
  Languages,
  MessageSquare,
  Moon,
  Palette,
  Sparkles,
  Sun,
  UserCog,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import LanguageToggle from "@/shared/components/ui/LanguageToggle";

import { ACCENT_COLORS, accentColorI18nKey } from "@/features/settings/theme";
import BaseModal, { EmbedModalContext } from "@/shared/components/modals/BaseModal";
import FeedbackModal from "@/features/feedback/FeedbackModal";
import ProfileModal from "@/features/profile/modals/ProfileModal";
import ManageWorkspacesModal from "@/features/workspaces/modals/ManageWorkspacesModal";
import WorkspaceMembersModal from "@/features/workspaces/modals/WorkspaceMembersModal";
import { useFriendManagement } from "@/features/profile/hooks/useFriendManagement";
import { useWorkspace, useWorkspaceActions } from "@/store/appStore";
import { useNavigation } from "@/shared/context/NavigationContext";
import { SettingsNavContext } from "@/features/settings/settingsNav";
import type { Workspace } from "@/types/workspace";
import AccountPanel from "@/features/settings/components/AccountPanel";
import DataExportImportPanel from "@/features/settings/components/DataExportImportPanel";
import ManageAssignmentsModal from "@/features/tasks/modals/ManageAssignmentsModal";
import ManageCompletedTasksModal from "@/features/tasks/modals/ManageCompletedTasksModal";
import ManageSessionsModal from "@/features/session/modals/ManageSessionsModal";
import TimezoneSelector from "@/features/settings/components/TimezoneSelector";
import { getLocalizedChangelog } from "@/features/settings/changelog/changelog";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useChangelog } from "@/features/settings/hooks/useChangelog";
import useTheme from "@/features/settings/hooks/useTheme";
import { promptInstall, useCanInstall } from "@/shared/utils/installPrompt";

interface AccentColor {
  name: string;
  value: string;
  class: string;
}

interface SettingsProps {
  isOpen: boolean;
  onClose: () => void;
}

type Tab =
  | "appearance" | "profile" | "account"
  | "workspaces" | "sharing" | "assignments" | "sessions" | "completedTasks"
  | "data" | "whatsNew" | "about";

// Side panel, grouped. Everything that used to open its own modal is a section here now.
const TAB_GROUPS: { label: string; tabs: { id: Tab; icon: React.ComponentType<any>; label: string }[] }[] = [
  { label: "General", tabs: [
    { id: "appearance", icon: Palette, label: "Appearance" },
    { id: "profile", icon: UserRound, label: "Profile & friends" },
    { id: "account", icon: UserCog, label: "Account" },
  ] },
  { label: "Manage", tabs: [
    { id: "workspaces", icon: FolderKanban, label: "Workspaces" },
    { id: "sharing", icon: Share2, label: "Sharing" },
    { id: "assignments", icon: BookOpen, label: "Assignments" },
    { id: "sessions", icon: History, label: "Sessions" },
    { id: "completedTasks", icon: CheckCircle, label: "Completed tasks" },
  ] },
  { label: "App", tabs: [
    { id: "data", icon: Database, label: "Data" },
    { id: "whatsNew", icon: Sparkles, label: "What's new" },
    { id: "about", icon: Info, label: "About" },
  ] },
];
const ALL_TABS = TAB_GROUPS.flatMap(g => g.tabs.map(tab => tab.id));
const EMBEDDED_TABS: Tab[] = ["profile", "workspaces", "sharing", "assignments", "sessions", "completedTasks"];

/** Sharing section: needs the workspace list and friends, loaded only while it's shown */
const SharingSection = ({ onClose }: { onClose: () => void }) => {
  const { user } = useAuth() as { user: { id?: string } | null };
  const userId = user?.id ?? null;
  const { friends } = useFriendManagement(userId);
  const { workspaces, currentWorkspace } = useWorkspace();
  const { setWorkspaces } = useWorkspaceActions();
  if (!userId) return <p className="p-6 text-[15px] tracking-tight text-(--text-secondary)">Sign in to share workspaces.</p>;
  return (
    <WorkspaceMembersModal
      isOpen
      onClose={onClose}
      workspaces={workspaces}
      initialWorkspaceId={currentWorkspace?.id ?? null}
      currentUserId={userId}
      friends={friends}
      onWorkspaceCreated={(ws: Workspace) => setWorkspaces([...workspaces, ws])}
      onLeftWorkspace={id => setWorkspaces(workspaces.filter(ws => ws.id !== id))}
    />
  );
};

/** Workspaces section: rename / icon / delete the workspaces I own */
const WorkspacesSection = ({ onClose }: { onClose: () => void }) => {
  const { user } = useAuth() as { user: { id?: string } | null };
  const userId = user?.id ?? null;
  const { workspaces, currentWorkspace } = useWorkspace();
  const { setWorkspaces, setCurrentWorkspace } = useWorkspaceActions();
  const owned = useMemo(
    () => workspaces.filter(ws => !ws.user_id || !userId || ws.user_id === userId),
    [workspaces, userId]
  );
  return (
    <ManageWorkspacesModal
      isOpen
      onClose={onClose}
      workspaces={owned}
      onWorkspaceUpdated={(updated: Workspace) => {
        setWorkspaces(workspaces.map(ws => (ws.id === updated.id ? updated : ws)));
        if (currentWorkspace?.id === updated.id) setCurrentWorkspace(updated);
      }}
      onWorkspaceDeleted={id => {
        const rest = workspaces.filter(ws => ws.id !== id);
        setWorkspaces(rest);
        if (currentWorkspace?.id === id) setCurrentWorkspace(rest[0] ?? null);
      }}
    />
  );
};

// Rework building blocks: a gray card with hairline-divided rows, captions at 15px, rows at 17px
const GROUP = "overflow-hidden rounded-3xl border border-(--text-primary)/15 divide-y divide-(--text-primary)/10";
const CAPTION = "mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)";
const ROW = "flex flex-col gap-3 px-5 py-4";
const ROW_TITLE = "flex items-center gap-2.5 text-[17px] font-semibold tracking-tight text-(--text-primary)";

const SettingsContent: React.FC = () => {
  const {
    accentPalette,
    setAccentPalette,
    themePreference,
    handleThemeChange,
    currentTheme,
  } = useTheme();
  const canInstall = useCanInstall();
  const { isLoggedIn } = useAuth();
  const [showFeedback, setShowFeedback] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("appearance");
  const { settingsRequest } = useNavigation();
  // openSettings('profile') etc. (from the navbar avatar, share buttons…) jumps to that section
  useEffect(() => {
    const requested = settingsRequest.section as Tab | null;
    if (requested && ALL_TABS.includes(requested)) setActiveTab(requested);
  }, [settingsRequest]);
  const goToSection = (section: string) => {
    if (ALL_TABS.includes(section as Tab)) setActiveTab(section as Tab);
  };
  const backToAppearance = () => setActiveTab("appearance");
  const { hasNewChanges, markAsSeen } = useChangelog();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    if (activeTab === "whatsNew" && markAsSeen) {
      markAsSeen();
    }
  }, [activeTab, markAsSeen]);

  const handleAccentColorChange = (color: string) => {
    setAccentPalette(color);
    localStorage.setItem("accentPalette", color);
    document.documentElement.style.setProperty("--accent-primary", color);
  };

  const selectedAccent = ACCENT_COLORS.find((c) => c.value === accentPalette);
  const selectedAccentName = selectedAccent ? t(accentColorI18nKey(selectedAccent.name)) : t("settings.custom");

  return (
    <>
        {/* Side panel (always, also on phones: icons only there) | content */}
        <SettingsNavContext.Provider value={goToSection}>
        <div className="flex h-full w-full min-w-0 overflow-hidden">
          <nav aria-label="Settings sections" className="flex w-16 shrink-0 flex-col gap-4 overflow-y-auto overflow-x-hidden border-r border-(--text-primary)/10 p-2 hide-scrollbar sm:w-60 sm:p-4">
            <div className="hidden sm:block">
              <ProfileButton variant="row" />
            </div>
            {TAB_GROUPS.map(group => (
              <div key={group.label} className="flex flex-col gap-0.5">
                <p className="mb-1 hidden px-3 text-[13px] font-semibold tracking-tight text-(--text-secondary)/70 sm:block">{group.label}</p>
                {group.tabs.map(({ id, icon: Icon, label }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      onClick={() => setActiveTab(id)}
                      aria-pressed={active}
                      title={label}
                      className={`relative flex w-full items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-left text-[17px] font-semibold tracking-tight hover:bg-(--text-primary)/6 sm:justify-start ${active ? 'text-(--accent-primary)' : 'text-(--text-secondary) hover:text-(--text-primary)'}`}
                    >
                      <Icon size={18} className="shrink-0" />
                      <span className="hidden flex-1 truncate sm:inline">{label}</span>
                      {id === "whatsNew" && hasNewChanges && <span className="absolute top-2 right-2 size-2 shrink-0 rounded-full bg-(--accent-primary) sm:static" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Sections that used to be their own modals: the modal renders in place (EmbedModalContext) */}
          {EMBEDDED_TABS.includes(activeTab) ? (
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
              <EmbedModalContext.Provider value={true}>
                {activeTab === "profile" && <ProfileModal isOpen onClose={backToAppearance} />}
                {activeTab === "workspaces" && <WorkspacesSection onClose={backToAppearance} />}
                {activeTab === "sharing" && <SharingSection onClose={backToAppearance} />}
                {activeTab === "assignments" && <ManageAssignmentsModal isOpen onClose={backToAppearance} />}
                {activeTab === "sessions" && <ManageSessionsModal isOpen onClose={backToAppearance} />}
                {activeTab === "completedTasks" && <ManageCompletedTasksModal isOpen onClose={backToAppearance} />}
              </EmbedModalContext.Provider>
            </div>
          ) : (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
            {activeTab === "appearance" && (
              <div className="space-y-6">
                <section>
                  <h3 className={CAPTION}>{t("settings.tabs.appearance")}</h3>
                  <div className={GROUP}>
                    {/* Theme */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <span className={ROW_TITLE}>
                        {currentTheme === "dark" ? <Moon size={18} className="text-(--text-secondary)" /> : <Sun size={18} className="text-(--text-secondary)" />}
                        {t("settings.theme.label")}
                      </span>
                      <div role="group" aria-label={t("settings.theme.label")} className="seg flex!">
                        <button onClick={() => handleThemeChange("light")} aria-pressed={themePreference === "light"} aria-label="Light theme" className="seg-item">
                          <Sun size={16} />{t("settings.theme.light")}
                        </button>
                        <button onClick={() => handleThemeChange("dark")} aria-pressed={themePreference === "dark"} aria-label="Dark theme" className="seg-item">
                          <Moon size={16} />{t("settings.theme.dark")}
                        </button>
                      </div>
                    </div>

                    {/* Accent color: round swatches; the chosen one gets a 2px ring (no scale, no motion) */}
                    <div className={ROW}>
                      <div className="flex items-center justify-between gap-3">
                        <span className={ROW_TITLE}>
                          <Palette size={18} className="text-(--text-secondary)" />
                          {t("settings.accentColor")}
                        </span>
                        <span className="text-[15px] font-semibold tracking-tight text-(--accent-primary)">{selectedAccentName}</span>
                      </div>
                      <div className="grid grid-cols-6 gap-2.5 sm:grid-cols-9">
                        {ACCENT_COLORS.map((color: AccentColor) => (
                          <button
                            key={color.value}
                            onClick={() => handleAccentColorChange(color.value)}
                            className={`relative mx-auto aspect-square w-full max-w-10 rounded-full ${
                              accentPalette === color.value
                                ? "ring-2 ring-(--text-primary) ring-offset-[3px] ring-offset-(--bg-primary)"
                                : ""
                            }`}
                            // The swatch always shows its own colour, never the current accent
                            style={{ backgroundColor: color.value }}
                            aria-label={t("accentColors.selectAria", { name: t(accentColorI18nKey(color.name)) })}
                            aria-pressed={accentPalette === color.value}
                            title={t(accentColorI18nKey(color.name))}
                          >
                            <span className="sr-only">{t(accentColorI18nKey(color.name))}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className={CAPTION}>{t("settings.language")} · {t("settings.timezone")}</h3>
                  <div className={GROUP}>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <span className={ROW_TITLE}>
                        <Languages size={18} className="text-(--text-secondary)" />
                        {t("settings.language")}
                      </span>
                      <LanguageToggle langs={["en", "es", "hi"]} />
                    </div>
                    <div className={ROW}>
                      <span className={ROW_TITLE}>
                        <Clock size={18} className="text-(--text-secondary)" />
                        {t("settings.timezone")}
                      </span>
                      <TimezoneSelector showCurrentTime={true} className="w-full" />
                    </div>
                  </div>
                </section>

                {/* Install as app (Edge/Chrome only offer this when not yet installed) */}
                {canInstall && (
                  <section>
                    <h3 className={CAPTION}>{t("settings.install.label")}</h3>
                    <div className={GROUP}>
                      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <p className="min-w-0 flex-1 text-[15px] tracking-tight text-(--text-secondary)">{t("settings.install.description")}</p>
                        <button
                          onClick={() => void promptInstall()}
                          className="flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[17px] font-semibold tracking-tight text-(--accent-primary)"
                        >
                          <Download size={17} />
                          {t("settings.install.button")}
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            )}

            {activeTab === "account" && <AccountPanel />}

            {activeTab === "data" && (
              <div className="space-y-6">
                <DataExportImportPanel />
              </div>
            )}

            {activeTab === "whatsNew" && (
              <div className="space-y-2.5">
                {getLocalizedChangelog(i18n.language).map((entry, index) => (
                  <div key={index} className="rounded-3xl border border-(--text-primary)/15 px-5 py-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-[17px] font-semibold tracking-tight text-(--text-primary)">{entry.date}</h4>
                      <span className="text-[13px] font-semibold tracking-tight text-(--text-secondary)">{entry.time}</span>
                    </div>
                    <div className="space-y-3">
                      {entry.changes.added && entry.changes.added.length > 0 && (
                        <div>
                          <h5 className="mb-1.5 flex items-center gap-2 text-[15px] font-semibold tracking-tight text-green-600 dark:text-green-400">
                            <span className="size-2 rounded-full bg-green-600 dark:bg-green-400" />
                            {t("settings.changelog.added")}
                          </h5>
                          <ul className="ml-4 list-disc space-y-1 marker:text-(--text-secondary)/50">
                            {entry.changes.added.map((change, i) => (
                              <li key={i} className="text-[15px] leading-snug tracking-tight text-(--text-secondary)">{change}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {entry.changes.improved && entry.changes.improved.length > 0 && (
                        <div>
                          <h5 className="mb-1.5 flex items-center gap-2 text-[15px] font-semibold tracking-tight text-blue-600 dark:text-blue-400">
                            <span className="size-2 rounded-full bg-blue-600 dark:bg-blue-400" />
                            {t("settings.changelog.improved")}
                          </h5>
                          <ul className="ml-4 list-disc space-y-1 marker:text-(--text-secondary)/50">
                            {entry.changes.improved.map((change, i) => (
                              <li key={i} className="text-[15px] leading-snug tracking-tight text-(--text-secondary)">{change}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {entry.changes.fixed && entry.changes.fixed.length > 0 && (
                        <div>
                          <h5 className="mb-1.5 flex items-center gap-2 text-[15px] font-semibold tracking-tight text-orange-600 dark:text-orange-400">
                            <span className="size-2 rounded-full bg-orange-600 dark:bg-orange-400" />
                            {t("settings.changelog.fixed")}
                          </h5>
                          <ul className="ml-4 list-disc space-y-1 marker:text-(--text-secondary)/50">
                            {entry.changes.fixed.map((change, i) => (
                              <li key={i} className="text-[15px] leading-snug tracking-tight text-(--text-secondary)">{change}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {entry.changes.soon && entry.changes.soon.length > 0 && (
                        <div>
                          <h5 className="mb-1.5 flex items-center gap-2 text-[15px] font-semibold tracking-tight text-purple-600 dark:text-purple-400">
                            <span className="size-2 rounded-full bg-purple-600 dark:bg-purple-400" />
                            {t("settings.changelog.comingSoon")}
                          </h5>
                          <ul className="ml-4 list-disc space-y-1 marker:text-(--text-secondary)/50">
                            {entry.changes.soon.map((change, i) => (
                              <li key={i} className="text-[15px] leading-snug tracking-tight text-(--text-secondary)">{change}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {entry.changes.removed && entry.changes.removed.length > 0 && (
                        <div>
                          <h5 className="mb-1.5 flex items-center gap-2 text-[15px] font-semibold tracking-tight text-red-600 dark:text-red-400">
                            <span className="size-2 rounded-full bg-red-600 dark:bg-red-400" />
                            {t("settings.changelog.removed")}
                          </h5>
                          <ul className="ml-4 list-disc space-y-1 marker:text-(--text-secondary)/50">
                            {entry.changes.removed.map((change, i) => (
                              <li key={i} className="text-[15px] leading-snug tracking-tight text-(--text-secondary) line-through">{change}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "about" && (
              <div className="space-y-2.5">
                {([
                  [t("settings.about.theStory"), t("settings.about.storyBody")],
                  [t("settings.about.aboutMe"), t("settings.about.aboutMeBody")],
                ] as const).map(([title, body]) => (
                  <section key={title} className="rounded-3xl border border-(--text-primary)/15 px-5 py-4">
                    <h3 className="mb-1.5 text-[17px] font-semibold tracking-tight text-(--text-primary)">{title}</h3>
                    <p className="text-[15px] leading-relaxed tracking-tight text-(--text-secondary)">{body}</p>
                  </section>
                ))}
                <section className="rounded-3xl border border-(--text-primary)/15 px-5 py-4">
                  <h3 className="mb-1.5 text-[17px] font-semibold tracking-tight text-(--text-primary)">{t("settings.about.getInTouch")}</h3>
                  <p className="mb-3 text-[15px] leading-relaxed tracking-tight text-(--text-secondary)">{t("settings.about.getInTouchBody")}</p>
                  <a href="mailto:info@unitracker.me" className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--accent-primary)">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="size-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25H4.5a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5H4.5a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-.876 1.797l-7.5 5.625a2.25 2.25 0 01-2.748 0l-7.5-5.625A2.25 2.25 0 012.25 6.993V6.75" />
                    </svg>
                    info@unitracker.me
                  </a>
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
                    {isLoggedIn && (
                      <button onClick={() => setShowFeedback(true)} className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">
                        <MessageSquare size={20} />
                        {t("feedback.button")}
                      </button>
                    )}
                    <a href="https://discord.gg/8sRswbPQQm" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">
                      <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="size-5" aria-hidden="true">
                        <path fill="currentColor" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
                      </svg>
                      Discord
                    </a>
                    <a href="https://github.com/rickypcyt/unitracker" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">
                      <Github size={20} />
                      GitHub
                    </a>
                  </div>
                </section>
                <p className="pt-2 text-center text-[13px] font-semibold tracking-tight text-(--text-secondary)">
                  {t("settings.about.thankYou")}
                </p>
              </div>
            )}
          </div>
          )}
        </div>
        </SettingsNavContext.Provider>
        {showFeedback && <FeedbackModal isOpen onClose={() => setShowFeedback(false)} />}
    </>
  );
};

const Settings: React.FC<SettingsProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("settings.title")}
      maxWidth="max-w-5xl"
      padding="none"
      height="h-[min(85dvh,46rem)]"
      className="overflow-hidden"
      footer={
        <div className="flex justify-end">
          <button onClick={onClose} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary)">
            {t("common.close", { defaultValue: "Close" })}
          </button>
        </div>
      }
    >
      <SettingsContent />
    </BaseModal>
  );
};

export { SettingsContent };
export default Settings;
