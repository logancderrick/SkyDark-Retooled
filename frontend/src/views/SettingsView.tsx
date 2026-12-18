import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import SettingsSidebar, { type SettingsSectionId } from "../components/Settings/SettingsSidebar";
import SettingsSection, { SettingRow } from "../components/Settings/SettingsSection";
import AddProfileModal from "../components/Settings/AddProfileModal";
import EditProfileColorModal from "../components/Settings/EditProfileColorModal";
import Toggle from "../components/Common/Toggle";
import Modal from "../components/Common/Modal";
import CloseIcon from "../components/Common/CloseIcon";
import { useAppContext, hashPin } from "../contexts/AppContext";
import PinPrompt from "../components/Common/PinPrompt";
import {
  GeneralIcon,
  CalendarSettingsIcon,
  DisplayIcon,
  LockIcon,
  DeveloperIcon,
} from "../components/Settings/SettingsIcons";
import { useViewportSimulator } from "../contexts/ViewportSimulatorContext";
import { VIEWPORT_PRESETS } from "../lib/viewportPresets";
import { useWeatherData } from "../hooks/useWeeklyWeather";
import { useSkydarkDataContext } from "../contexts/SkydarkDataContext";
import { REMOTE_CALENDAR_DEFAULT_COLORS } from "../components/Calendar/EventColorPattern";
import { CameraIcon } from "../components/Layout/SidebarIcons";
import { getCustomHassUrl, setCustomHassUrl } from "../lib/haConnection";
import { useToast } from "../contexts/ToastContext";
import { fileToCompressedDataUrl } from "../lib/imageUpload";
import { saveWeatherBackgroundWS } from "../lib/skyDarkApi";
import { useResolvedMediaUrl } from "../hooks/useResolvedMediaUrl";

export default function SettingsView() {
  const {
    familyMembers: members,
    addFamilyMember,
    updateFamilyMember,
    removeFamilyMember,
    settings,
    setSettings,
    verifyPin,
    isLocked,
    unlockApp,
  } = useAppContext();
  const navigate = useNavigate();
  const viewportSimulator = useViewportSimulator();
  const weather = useWeatherData();
  const skydark = useSkydarkDataContext();
  const { showToast } = useToast();
  const conn = skydark?.data?.connection ?? null;
  const pendingPinActionRef = useRef<(() => void) | null>(null);
  const [remoteDraft, setRemoteDraft] = useState(() =>
    (settings.remoteCalendarEntities ?? []).join("\n"),
  );
  useEffect(() => {
    setRemoteDraft((settings.remoteCalendarEntities ?? []).join("\n"));
  }, [settings.remoteCalendarEntities]);
  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [showDisableLockPrompt, setShowDisableLockPrompt] = useState(false);
  const [showSetPin, setShowSetPin] = useState(false);
  const [setPinStep, setSetPinStep] = useState<"current" | "new" | "confirm">("current");
  const [newPinForConfirm, setNewPinForConfirm] = useState("");
  const [pinError, setPinError] = useState("");
  const [addProfileOpen, setAddProfileOpen] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<{ id: string; name: string } | null>(null);
  const [memberDeleteError, setMemberDeleteError] = useState<string | null>(null);
  const [memberDeleting, setMemberDeleting] = useState(false);
  const [editColorMember, setEditColorMember] = useState<{ id: string; name: string; color: string } | null>(null);
  const [customHassUrl, setCustomHassUrlLocal] = useState<string>(() => getCustomHassUrl() ?? "");
  const [hassUrlChangeMessage, setHassUrlChangeMessage] = useState<string>("");
  const [weatherImagePreview, setWeatherImagePreview] = useState<string | null>(null);
  const [weatherImageLoading, setWeatherImageLoading] = useState(false);
  const [weatherImageError, setWeatherImageError] = useState<string | null>(null);
  const resolvedWeatherBackground = useResolvedMediaUrl(settings.weatherBackgroundImageUrl, conn);
  const shownWeatherPreview = weatherImagePreview ?? resolvedWeatherBackground ?? null;

  const handleAddProfile = (result: { name: string; color: string }) => {
    addFamilyMember({
      name: result.name,
      color: result.color,
      initial: result.name.charAt(0).toUpperCase(),
    });
    setAddProfileOpen(false);
  };

  const handleSetPinVerify = (pin: string): boolean => {
    if (setPinStep === "current") {
      if (settings.pinCodeHash && hashPin(pin) !== settings.pinCodeHash) return false;
      setPinError("");
      const pending = pendingPinActionRef.current;
      if (pending) {
        pending();
        pendingPinActionRef.current = null;
        handleSetPinClose();
        return true;
      }
      setSetPinStep("new");
      return false;
    }
    if (setPinStep === "new") {
      setNewPinForConfirm(pin);
      setSetPinStep("confirm");
      setPinError("");
      return false;
    }
    if (setPinStep === "confirm") {
      if (pin !== newPinForConfirm) {
        setPinError("PINs do not match");
        return false;
      }
      setSettings({ pinCodeHash: hashPin(pin) });
      setShowSetPin(false);
      setSetPinStep("current");
      setNewPinForConfirm("");
      pendingPinActionRef.current?.();
      pendingPinActionRef.current = null;
      return true;
    }
    return false;
  };

  const handleSetPinClose = () => {
    setShowSetPin(false);
    setSetPinStep("current");
    setNewPinForConfirm("");
    setPinError("");
    pendingPinActionRef.current = null;
  };

  const handleLockEnabledChange = (checked: boolean) => {
    if (checked) {
      if (!settings.pinCodeHash) {
        setPinError("");
        setShowSetPin(true);
        setSetPinStep("new");
        setNewPinForConfirm("");
        pendingPinActionRef.current = () => {
          setSettings({ lockEnabled: true });
          setShowSetPin(false);
        };
        return;
      }
      setSettings({ lockEnabled: true });
      return;
    }
    setShowDisableLockPrompt(true);
  };

  const handleDisableLockVerify = (pin: string): boolean => {
    if (!pin && settings.pinCodeHash) return false;
    const ok = !settings.pinCodeHash || verifyPin(pin);
    if (ok) {
      setSettings({ lockEnabled: false });
      setShowDisableLockPrompt(false);
      return true;
    }
    return false;
  };

  const handleHassUrlChange = (newUrl: string) => {
    const trimmed = newUrl.trim();
    setCustomHassUrlLocal(trimmed);
    setHassUrlChangeMessage("");

    if (!trimmed) {
      // Clearing the custom URL
      setCustomHassUrl(undefined);
      setHassUrlChangeMessage("Custom HA URL cleared. Using current origin on next reload.");
      return;
    }

    // Validate URL format
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
      setHassUrlChangeMessage('URL must start with http:// or https://');
      return;
    }

    try {
      new URL(trimmed); // Validate URL syntax
      setCustomHassUrl(trimmed);
      setSettings({ homeAssistantUrl: trimmed });
      setHassUrlChangeMessage("URL saved. Reload the page to reconnect.");
    } catch {
      setHassUrlChangeMessage("Invalid URL format");
    }
  };

  const handleWeatherImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setWeatherImageError(null);

    if (!file.type.startsWith("image/")) {
      setWeatherImageError("Please select an image file (PNG, JPG, etc.)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setWeatherImageError("Image must be smaller than 5MB");
      return;
    }

    setWeatherImageLoading(true);
    try {
      const dataUrl = await fileToCompressedDataUrl(file, { maxDimension: 1920, quality: 0.82 });
      if (conn) {
        // Store the image as a media file; keep only a small URL in the settings blob.
        const previousUrl = settings.weatherBackgroundImageUrl;
        const res = await saveWeatherBackgroundWS(conn, dataUrl, previousUrl);
        if (!res?.url) throw new Error("Upload failed");
        setWeatherImagePreview(null);
        setSettings({ weatherBackgroundImageUrl: res.url });
      } else {
        setWeatherImagePreview(dataUrl);
        setSettings({ weatherBackgroundImageUrl: dataUrl });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not read image";
      setWeatherImageError(message);
      showToast(message);
    } finally {
      setWeatherImageLoading(false);
    }
  };

  const handleClearWeatherImage = () => {
    setWeatherImagePreview(null);
    setWeatherImageError(null);
    setSettings({ weatherBackgroundImageUrl: undefined });
  };

  const handleDeleteMember = async () => {
    if (!memberToDelete) return;
    setMemberDeleteError(null);
    setMemberDeleting(true);
    try {
      await removeFamilyMember(memberToDelete.id);
      setMemberToDelete(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not delete profile";
      setMemberDeleteError(message);
      showToast(message);
    } finally {
      setMemberDeleting(false);
    }
  };

  const requireUnlockToChangeSettings =
    settings.lockEnabled && isLocked && settings.lockedFeatures.changeSettings;

  if (requireUnlockToChangeSettings) {
    return (
      <div className="h-full flex bg-skydark-bg items-center justify-center p-4">
        <PinPrompt
          open
          onClose={() => navigate(-1)}
          onVerify={(pin) => unlockApp(pin)}
          onSuccess={() => {}}
          title="Enter PIN to change settings"
        />
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col sm:flex-row bg-skydark-bg">
      <SettingsSidebar activeId={activeSection} onSelect={setActiveSection} />

      <div className="relative flex-1 min-w-0 min-h-0 py-4 sm:py-6 px-4 sm:px-8 pb-20 overflow-y-auto [scrollbar-width:thin] [mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)]">
        {activeSection === "general" && (
          <>
            <h2 className="text-xl font-semibold text-skydark-text mb-6">General</h2>

            <SettingsSection title="Family" icon={<GeneralIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <div className="py-3">
                <label className="block text-sm font-medium text-skydark-text mb-1.5">Family name</label>
                <input
                  type="text"
                  value={settings.familyName ?? ""}
                  placeholder="Family name"
                  onChange={(e) => setSettings({ familyName: e.target.value })}
                  className="input-skydark max-w-md"
                />
              </div>
              <div className="py-3">
                <label className="block text-sm font-medium text-skydark-text mb-2">Family members</label>
                <ul className="space-y-2">
                  {members.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center gap-3 p-3 rounded-card-lg bg-skydark-surface shadow-skydark"
                    >
                      <div
                        className="w-10 h-10 aspect-square rounded-full shrink-0 flex items-center justify-center text-white font-semibold"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.initial}
                      </div>
                      <span className="flex-1 font-medium text-skydark-text">{m.name}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditColorMember({ id: m.id, name: m.name, color: m.color })}
                          className="text-sm font-medium text-skydark-accent hover:underline"
                        >
                          Edit color
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMemberDeleteError(null);
                            setMemberToDelete({ id: m.id, name: m.name });
                          }}
                          disabled={members.length <= 1}
                          className="p-2.5 rounded-lg hover:bg-red-50 text-skydark-text-secondary hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-skydark-text-secondary"
                          aria-label={`Delete ${m.name}`}
                          title={members.length <= 1 ? "At least one profile is required" : `Delete ${m.name}`}
                        >
                          <CloseIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setAddProfileOpen(true)}
                  className="mt-2 text-sm font-medium text-skydark-accent hover:underline"
                >
                  + Add profile
                </button>
              </div>
            </SettingsSection>

            <SettingsSection title="Display" icon={<GeneralIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <div className="py-3">
                <label className="block text-sm font-medium text-skydark-text mb-1.5">Weather ZIP code (US)</label>
                <div className="flex items-center gap-2 max-w-md">
                  <input
                    type="tel"
                    value={settings.weatherZipCode ?? ""}
                    onChange={(e) => setSettings({ weatherZipCode: e.target.value })}
                    placeholder="12345"
                    className="input-skydark flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => weather.refresh()}
                    disabled={weather.refreshing}
                    className="btn-secondary whitespace-nowrap disabled:opacity-60"
                  >
                    {weather.refreshing ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
                {weather.locationLabel && (
                  <p className="mt-1 text-xs text-skydark-text-secondary">
                    {weather.locationLabel}
                  </p>
                )}
                <p className="mt-1 text-xs text-skydark-text-secondary">
                  Leave blank to use device location.
                </p>
              </div>
              <SettingRow
                label="Show 7-day forecast in top header"
                control={
                  <Toggle
                    checked={settings.showTopWeeklyForecast ?? false}
                    onChange={(checked) => setSettings({ showTopWeeklyForecast: checked })}
                    aria-label="Show top 7-day forecast"
                  />
                }
              />
            </SettingsSection>

          </>
        )}

        {activeSection === "lock" && (
          <>
            <h2 className="text-xl font-semibold text-skydark-text mb-6">Lock</h2>
            <SettingsSection title="Lock" icon={<LockIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <SettingRow
                label="Enable lock"
                control={
                  <Toggle
                    checked={settings.lockEnabled}
                    onChange={handleLockEnabledChange}
                    aria-label="Enable lock"
                  />
                }
              />
              {settings.lockEnabled && settings.pinCodeHash && !isLocked && (
                <div className="py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPinError("");
                      setSetPinStep("current");
                      setNewPinForConfirm("");
                      setShowSetPin(true);
                    }}
                    className="text-sm font-medium text-skydark-accent hover:underline"
                  >
                    Change PIN
                  </button>
                </div>
              )}
              {settings.lockEnabled && (
                <>
                  <SettingRow
                    label="Re-lock after inactivity"
                    control={
                      <Toggle
                        checked={settings.autoRelockEnabled}
                        onChange={(checked) => setSettings({ autoRelockEnabled: checked })}
                        aria-label="Auto-relock on inactivity"
                      />
                    }
                  />
                  {settings.autoRelockEnabled && (
                    <div className="py-2">
                      <label className="block text-sm font-medium text-skydark-text mb-1.5">Inactivity timeout (minutes)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={settings.autoRelockMinutes}
                        onChange={(e) => {
                          const n = parseInt(e.target.value, 10);
                          if (!Number.isNaN(n) && n >= 1 && n <= 60) setSettings({ autoRelockMinutes: n });
                        }}
                        className="input-skydark w-24 py-2"
                      />
                    </div>
                  )}
                  {!isLocked && (
                    <>
                      <div className="pt-4 pb-2">
                        <span className="text-sm font-medium text-skydark-text">Lock individual features when locked</span>
                      </div>
                      {(
                        [
                          ["addEvents", "Add events"],
                          ["editDeleteEvents", "Edit & delete events"],
                          ["createLists", "Create lists"],
                          ["deleteLists", "Delete lists"],
                          ["addItemsToLists", "Add items to lists"],
                          ["checkLists", "Check lists"],
                          ["addChores", "Add chores"],
                          ["deleteChores", "Delete chores"],
                          ["completeChores", "Complete chores"],
                          ["addRewards", "Add rewards"],
                          ["claimRewards", "Claim rewards"],
                          ["changeSettings", "Change any settings"],
                        ] as const
                      ).map(([key, label]) => (
                        <SettingRow
                          key={key}
                          label={label}
                          control={
                            <Toggle
                              checked={settings.lockedFeatures[key]}
                              onChange={(checked) =>
                                setSettings({
                                  lockedFeatures: { ...settings.lockedFeatures, [key]: checked },
                                })
                              }
                              aria-label={label}
                            />
                          }
                        />
                      ))}
                    </>
                  )}
                </>
              )}
            </SettingsSection>
          </>
        )}

        {activeSection === "calendar" && (
          <>
            <h2 className="text-xl font-semibold text-skydark-text mb-6">Calendar</h2>

            <SettingsSection title="Family calendar" icon={<CalendarSettingsIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <p className="text-sm text-skydark-text-secondary mb-3">
                When you add an event from the calendar, you pick a Home Assistant <span className="font-medium text-skydark-text">calendar.*</span>{" "}
                entity (from your merged list below). Events are created there via Home Assistant so they can sync with Google,
                Apple, etc. The profile default here is only used when editing SkyDark events that are stored on a family profile.
              </p>
              <label className="block text-sm font-medium text-skydark-text mb-1.5">Default profile for SkyDark-stored events</label>
              <select
                value={
                  settings.defaultFamilyCalendarMemberId &&
                  members.some((m) => m.id === settings.defaultFamilyCalendarMemberId)
                    ? settings.defaultFamilyCalendarMemberId
                    : "__auto__"
                }
                onChange={(e) => {
                  const v = e.target.value;
                  setSettings({
                    defaultFamilyCalendarMemberId: v === "__auto__" ? undefined : v,
                  });
                }}
                className="input-skydark w-full max-w-lg"
                aria-label="Default family profile for SkyDark-stored events"
              >
                <option value="__auto__">Auto (profile named Family, or first member)</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <label className="block text-sm font-medium text-skydark-text mb-1.5 mt-6">
                Default Home Assistant calendar for new events (optional)
              </label>
              <input
                type="text"
                className="input-skydark w-full max-w-lg font-mono text-sm"
                placeholder="calendar.google_com_family"
                value={settings.pushEventsToCalendarEntityId ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  setSettings({ pushEventsToCalendarEntityId: v ? v : undefined });
                }}
                spellCheck={false}
                aria-label="Home Assistant calendar entity to push new events to"
              />
              <p className="text-xs text-skydark-text-secondary mt-2 max-w-lg">
                If set, the Add Event screen selects this calendar first when it appears in your merged list. The panel calls{" "}
                <span className="font-mono">calendar.create_event</span> on the calendar you choose when saving a new event. Use a
                calendar you can write to. If you merge the same calendar as a remote source, events may appear twice until you hide
                one source.
              </p>
            </SettingsSection>

            <SettingsSection title="Calendar camera preview" icon={<CameraIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <p className="text-sm text-skydark-text-secondary mb-3">
                Show a live camera strip at the top of the Calendar page (same streams as Cameras). Enter one or two{" "}
                <span className="font-mono text-skydark-text">camera.*</span> entity IDs; with two, the preview alternates
                between them.{" "}
                <strong className="font-medium text-skydark-text">UniFi Protect:</strong> enable{" "}
                <span className="font-medium">Share Livestream</span> (RTSP/S) on each camera in Protect so Home Assistant can
                serve live video —{" "}
                <a
                  href="https://www.home-assistant.io/integrations/unifiprotect/#camera-streams"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-skydark-accent underline"
                >
                  camera streams setup
                </a>
                .
              </p>
              <label className="block text-sm font-medium text-skydark-text mb-1.5">Camera entity 1</label>
              <input
                type="text"
                className="input-skydark w-full max-w-lg font-mono text-sm mb-4"
                placeholder="e.g. camera.front_porch_high_resolution_channel"
                value={settings.calendarPreviewCameras?.[0] ?? ""}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  const second = settings.calendarPreviewCameras?.[1]?.trim() ?? "";
                  const next = [v, second].filter(Boolean);
                  setSettings({ calendarPreviewCameras: next });
                }}
                spellCheck={false}
                aria-label="First calendar preview camera entity ID"
              />
              <label className="block text-sm font-medium text-skydark-text mb-1.5">Camera entity 2 (optional)</label>
              <input
                type="text"
                className="input-skydark w-full max-w-lg font-mono text-sm mb-4"
                placeholder="e.g. camera.carport_high_resolution_channel"
                value={settings.calendarPreviewCameras?.[1] ?? ""}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  const first = settings.calendarPreviewCameras?.[0]?.trim() ?? "";
                  const next = [first, v].filter(Boolean);
                  setSettings({ calendarPreviewCameras: next });
                }}
                spellCheck={false}
                aria-label="Second calendar preview camera entity ID"
              />
              <label className="block text-sm font-medium text-skydark-text mb-1.5">Rotate every (seconds)</label>
              <input
                type="number"
                min={10}
                max={120}
                className="input-skydark w-full max-w-[140px] mb-2"
                value={settings.calendarPreviewRotateSeconds}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isNaN(n)) return;
                  setSettings({ calendarPreviewRotateSeconds: Math.min(120, Math.max(10, n)) });
                }}
                aria-label="Seconds between alternating cameras"
              />
              <p className="text-xs text-skydark-text-secondary max-w-lg">
                Clear both fields to hide the preview. Values are saved with your other SkyDark settings.
              </p>
            </SettingsSection>

            <SettingsSection title="Remote calendars" icon={<CalendarSettingsIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <p className="text-sm text-skydark-text-secondary mb-3">
                Add Home Assistant calendar entity IDs (one per line), for example from the Remote Calendar integration.
                Events from these calendars are merged into SkyDark. Use the buttons on the calendar view to show or hide each source.
              </p>
              <label className="block text-sm font-medium text-skydark-text mb-1.5">Calendar entities</label>
              <textarea
                value={remoteDraft}
                onChange={(e) => setRemoteDraft(e.target.value)}
                onBlur={() => {
                  const ids = remoteDraft
                    .split(/[\n,]+/)
                    .map((s) => s.trim())
                    .filter((s) => s.startsWith("calendar."));
                  const prevColors = settings.remoteCalendarColors ?? {};
                  const prevLabels = settings.remoteCalendarLabels ?? {};
                  const nextColors: Record<string, string> = {};
                  const nextLabels: Record<string, string> = {};
                  ids.forEach((id, i) => {
                    const existing = prevColors[id]?.trim();
                    nextColors[id] =
                      existing && /^#[0-9A-Fa-f]{6}$/i.test(existing)
                        ? existing
                        : REMOTE_CALENDAR_DEFAULT_COLORS[i % REMOTE_CALENDAR_DEFAULT_COLORS.length];
                    const label = prevLabels[id]?.trim();
                    if (label) nextLabels[id] = label;
                  });
                  setSettings({
                    remoteCalendarEntities: ids,
                    remoteCalendarColors: nextColors,
                    remoteCalendarLabels: nextLabels,
                  });
                  void skydark?.refetchEvents();
                }}
                rows={5}
                className="input-skydark w-full max-w-lg font-mono text-sm"
                placeholder={"calendar.google_personal\ncalendar.family"}
                spellCheck={false}
              />
              {(settings.remoteCalendarEntities ?? []).length > 0 && (
                <div className="mt-4 space-y-3 max-w-lg">
                  <p className="text-sm font-medium text-skydark-text">Display names and colors</p>
                  <p className="text-xs text-skydark-text-secondary">
                    Optional friendly names appear on calendar filter chips and in the Add Event picker. Colors match event chips
                    and toggles.
                  </p>
                  {(settings.remoteCalendarEntities ?? []).map((eid, i) => (
                    <div
                      key={eid}
                      className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 border-b border-skydark-border pb-3 last:border-0 last:pb-0"
                    >
                      <span
                        className="text-xs text-skydark-text-secondary font-mono truncate flex-1 min-w-0 sm:max-w-[14rem]"
                        title={eid}
                      >
                        {eid}
                      </span>
                      <input
                        type="text"
                        className="input-skydark flex-1 min-w-[8rem] max-w-md text-sm"
                        placeholder="Display name (optional)"
                        value={settings.remoteCalendarLabels?.[eid] ?? ""}
                        onChange={(e) =>
                          setSettings({
                            remoteCalendarLabels: {
                              ...(settings.remoteCalendarLabels ?? {}),
                              [eid]: e.target.value,
                            },
                          })
                        }
                        aria-label={`Display name for ${eid}`}
                      />
                      <input
                        type="color"
                        aria-label={`Color for ${eid}`}
                        value={
                          (() => {
                            const c = settings.remoteCalendarColors?.[eid]?.trim();
                            return c && /^#[0-9A-Fa-f]{6}$/i.test(c)
                              ? c
                              : REMOTE_CALENDAR_DEFAULT_COLORS[i % REMOTE_CALENDAR_DEFAULT_COLORS.length];
                          })()
                        }
                        onChange={(e) =>
                          setSettings({
                            remoteCalendarColors: {
                              ...(settings.remoteCalendarColors ?? {}),
                              [eid]: e.target.value,
                            },
                          })
                        }
                        className="h-9 w-14 cursor-pointer rounded border border-skydark-border bg-skydark-surface p-0.5 shrink-0"
                      />
                    </div>
                  ))}
                </div>
              )}
            </SettingsSection>
          </>
        )}

        {activeSection === "display" && (
          <>
            <h2 className="text-xl font-semibold text-skydark-text mb-6">Display</h2>
            <SettingsSection title="Appearance" icon={<DisplayIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <SettingRow
                label="Dark theme"
                value="Applies across the whole panel (calendar, chores, lists, settings)."
                control={
                  <Toggle
                    checked={settings.themePreference === "dark"}
                    onChange={(checked) => setSettings({ themePreference: checked ? "dark" : "light" })}
                    aria-label="Use dark theme"
                  />
                }
              />
            </SettingsSection>

            <SettingsSection title="Home Assistant" icon={<DisplayIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <div className="py-3">
                <label className="block text-sm font-medium text-skydark-text mb-1.5">
                  Home Assistant instance URL (optional)
                </label>
                <input
                  type="text"
                  value={customHassUrl}
                  onChange={(e) => handleHassUrlChange(e.target.value)}
                  className="input-skydark max-w-md font-mono text-sm"
                  placeholder="https://ha.example.com or http://homeassistant.local:8123"
                  spellCheck={false}
                />
                {hassUrlChangeMessage && (
                  <p className={`mt-1.5 text-xs ${
                    hassUrlChangeMessage.includes("Invalid") || hassUrlChangeMessage.includes("must start")
                      ? "text-red-500"
                      : "text-green-600"
                  }`}>
                    {hassUrlChangeMessage}
                  </p>
                )}
                <p className="text-xs text-skydark-text-secondary mt-2 max-w-md">
                  Leave blank to use the current origin. Change this only if you're accessing HA through a proxy or custom URL. A page reload is required for changes to take effect.
                </p>
              </div>
            </SettingsSection>

            <SettingsSection title="Weather Card" icon={<DisplayIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <div className="py-3">
                <label className="block text-sm font-medium text-skydark-text mb-1.5">
                  Weather card background image (optional)
                </label>
                {shownWeatherPreview && (
                  <div className="mb-4 rounded-lg overflow-hidden border border-skydark-border bg-skydark-surface">
                    <img
                      src={shownWeatherPreview}
                      alt="Weather card background preview"
                      className="w-full h-32 object-cover"
                    />
                  </div>
                )}
                {weatherImageError && (
                  <p className="mb-3 text-sm text-red-600" role="alert">
                    {weatherImageError}
                  </p>
                )}
                <div className="flex items-center gap-3">
                  <label className="relative inline-block">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleWeatherImageChange}
                      disabled={weatherImageLoading}
                      className="hidden"
                    />
                    <span className="btn-secondary inline-block disabled:opacity-60 cursor-pointer">
                      {weatherImageLoading ? "Loading..." : "Choose Image"}
                    </span>
                  </label>
                  {shownWeatherPreview && (
                    <button
                      type="button"
                      onClick={handleClearWeatherImage}
                      className="text-sm font-medium text-red-500 hover:text-red-600"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p className="text-xs text-skydark-text-secondary mt-2 max-w-md">
                  Upload a PNG or JPG image (max 5MB) to use as the weather card background. Leave empty to use the default background. Changes apply immediately.
                </p>
              </div>
            </SettingsSection>
          </>
        )}

        {activeSection === "developer" && (
          <>
            <h2 className="text-xl font-semibold text-skydark-text mb-6">Developer</h2>
            <SettingsSection title="Viewport Tester" icon={<DeveloperIcon className="w-5 h-5 text-skydark-text-secondary" />}>
              <SettingRow
                label="Developer Mode"
                control={
                  <Toggle
                    checked={viewportSimulator.developerMode}
                    onChange={viewportSimulator.setDeveloperMode}
                    aria-label="Developer mode"
                  />
                }
              />
              <div className="py-3">
                <label className="block text-sm font-medium text-skydark-text mb-1.5">Device preset</label>
                <select
                  value={viewportSimulator.presetId}
                  onChange={(e) => viewportSimulator.setPresetId(e.target.value)}
                  className="input-skydark max-w-[280px]"
                  aria-label="Device preset"
                >
                  {VIEWPORT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <SettingRow
                label="Orientation"
                value={viewportSimulator.orientation === "landscape" ? "Landscape" : "Portrait"}
                control={
                  <Toggle
                    checked={viewportSimulator.orientation === "landscape"}
                    onChange={(checked) =>
                      viewportSimulator.setOrientation(checked ? "landscape" : "portrait")
                    }
                    aria-label="Landscape orientation"
                  />
                }
              />
              <SettingRow
                label="Show safe-area padding"
                control={
                  <Toggle
                    checked={viewportSimulator.showSafeArea}
                    onChange={viewportSimulator.setShowSafeArea}
                    aria-label="Show safe-area padding"
                  />
                }
              />
              <SettingRow
                label="Show grid overlay"
                control={
                  <Toggle
                    checked={viewportSimulator.showGrid}
                    onChange={viewportSimulator.setShowGrid}
                    aria-label="Show grid overlay"
                  />
                }
              />
              <div className="pt-3">
                <button
                  type="button"
                  onClick={viewportSimulator.resetToRealDevice}
                  className="btn-secondary"
                >
                  Reset to real device
                </button>
              </div>
            </SettingsSection>
          </>
        )}
      </div>

      <AddProfileModal
        open={addProfileOpen}
        onClose={() => setAddProfileOpen(false)}
        onAdd={handleAddProfile}
      />

      <Modal
        open={!!memberToDelete}
        onClose={() => setMemberToDelete(null)}
        title={memberToDelete ? `Delete ${memberToDelete.name}?` : "Delete profile"}
        variant="center"
      >
        {memberToDelete && (
          <div className="space-y-4">
            <p className="text-sm text-skydark-text-secondary">
              This will remove {memberToDelete.name} from family members. Their chores and points move to another
              family member; events stay on the calendar. This cannot be undone.
            </p>
            {memberDeleteError && (
              <p className="text-sm text-red-600" role="alert">
                {memberDeleteError}
              </p>
            )}
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setMemberToDelete(null)}
                disabled={memberDeleting}
                className="btn-secondary disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteMember()}
                disabled={memberDeleting}
                className="px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-medium hover:bg-red-600 disabled:opacity-60"
              >
                {memberDeleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <EditProfileColorModal
        open={!!editColorMember}
        member={editColorMember}
        onClose={() => setEditColorMember(null)}
        onSelectColor={(color) => {
          if (editColorMember) {
            updateFamilyMember(editColorMember.id, { color });
            setEditColorMember(null);
          }
        }}
      />

      <PinPrompt
        key={setPinStep}
        open={showSetPin}
        onClose={handleSetPinClose}
        onVerify={handleSetPinVerify}
        title={
          setPinStep === "current"
            ? settings.pinCodeHash
              ? "Enter current PIN"
              : "Enter new PIN"
            : setPinStep === "new"
              ? "Enter new PIN"
              : "Confirm new PIN"
        }
        error={pinError}
      />

      <PinPrompt
        open={showDisableLockPrompt}
        onClose={() => setShowDisableLockPrompt(false)}
        onVerify={handleDisableLockVerify}
        title="Enter PIN to disable lock"
        allowBypass
        onBypass={() => {
          setSettings({ lockEnabled: false });
          setShowDisableLockPrompt(false);
        }}
      />
    </div>
  );
}
