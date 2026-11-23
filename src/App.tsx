import { useEffect, useRef, useState } from "react";
import { BeatportDrawer } from "./components/BeatportDrawer";
import { FolderModal } from "./components/FolderModal";
import { StatusBar } from "./components/StatusBar";
import { TagSidebar } from "./components/TagSidebar";
import { TrackTable } from "./components/TrackTable";
import { WaveformPlayer } from "./components/WaveformPlayer";
import { useTheme } from "./lib/themes";
import { useLibrary } from "./state/useLibrary";
import { PHRASE_BARS, usePlayback } from "./state/usePlayback";
import { useTagGroups } from "./state/useTagGroups";
import type { Track } from "./types";
import { useWorkspace } from "./state/useWorkspace";

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export default function App() {
  const [theme, setTheme] = useTheme();
  const library = useLibrary();
  const workspace = useWorkspace(library);
  const tagGroups = useTagGroups();
  const waveformRef = useRef<HTMLDivElement>(null);
  const playback = usePlayback(waveformRef, library.activeTrack, theme);
  const [beatportOpen, setBeatportOpen] = useState(false);

  const { toggle: togglePlayback, jumpBars } = playback;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === " ") {
        event.preventDefault();
        togglePlayback();
      } else if (event.key === "[") {
        jumpBars(-PHRASE_BARS);
      } else if (event.key === "]") {
        jumpBars(PHRASE_BARS);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlayback, jumpBars]);

  const { activeTrack, applyTrackPatch } = library;

  // Match the selected rows; with nothing selected, match the whole library.
  // Snapshotted when the drawer opens so the list doesn't shift under a running lookup.
  const [beatportTracks, setBeatportTracks] = useState<Track[]>([]);
  const openBeatport = () => {
    const picked = library.orderedTracks.filter((t) => library.selectedIds.has(t.id));
    setBeatportTracks(picked.length > 0 ? picked : library.orderedTracks);
    setBeatportOpen(true);
  };

  return (
    <div className="flex h-full flex-col bg-bg text-fg">
      <WaveformPlayer
        track={activeTrack}
        hasTracks={library.trackCount > 0}
        playback={playback}
        waveformRef={waveformRef}
        pendingCount={library.pendingCount}
        canUndo={workspace.canUndo}
        busy={workspace.busy}
        writing={workspace.writing}
        undoing={workspace.undoing}
        theme={theme}
        onThemeChange={setTheme}
        onOpenFolder={workspace.openFolderModal}
        onMatchBeatport={openBeatport}
        onWriteTags={() => void workspace.write()}
        onUndo={() => void workspace.undo()}
      />

      <div className="relative flex min-h-0 flex-1">
        <TrackTable
          library={library}
          tracks={library.orderedTracks}
          loading={workspace.scanning}
          hasFolder={workspace.folder !== null}
        />
        <TagSidebar
          groups={tagGroups.groups}
          targets={library.targetTracks}
          onApplyTag={library.applyTag}
          onAddTag={tagGroups.addTag}
          onAddGroup={tagGroups.addGroup}
        />
        {beatportOpen && beatportTracks.length > 0 && (
          <BeatportDrawer
            tracks={beatportTracks}
            activeId={library.activeId}
            overwrite={library.overwrite}
            onApply={applyTrackPatch}
            onClose={() => setBeatportOpen(false)}
          />
        )}
      </div>

      <StatusBar
        status={workspace.status}
        busy={workspace.busy}
        folder={workspace.folder}
        trackCount={library.trackCount}
        onDismiss={workspace.dismissStatus}
      />

      {workspace.folderModalOpen && (
        <FolderModal
          currentFolder={workspace.folder}
          onSelect={workspace.chooseFolder}
          onClose={workspace.closeFolderModal}
        />
      )}
    </div>
  );
}
