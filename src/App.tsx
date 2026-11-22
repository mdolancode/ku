import { useCallback, useEffect, useState } from "react";
import { BeatportDrawer } from "./components/BeatportDrawer";
import { FolderModal } from "./components/FolderModal";
import { TagSidebar } from "./components/TagSidebar";
import { TrackTable } from "./components/TrackTable";
import { WaveformPlayer } from "./components/WaveformPlayer";
import { SAMPLE_TRACKS } from "./data/sampleTracks";
import { readStorage, STORAGE_KEYS, writeStorage } from "./lib/storage";
import { useTheme } from "./lib/themes";
import { useLibrary } from "./state/useLibrary";
import { usePlayback } from "./state/usePlayback";
import { useTagGroups } from "./state/useTagGroups";

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export default function App() {
  const [theme, setTheme] = useTheme();
  const library = useLibrary(SAMPLE_TRACKS);
  const playback = usePlayback(library.activeTrack);
  const tagGroups = useTagGroups();

  // First launch (no remembered folder) opens the picker modal; later launches go straight in.
  const [folder, setFolder] = useState<string | null>(() => readStorage(STORAGE_KEYS.folder));
  const [folderModalOpen, setFolderModalOpen] = useState(() => folder === null);
  const [beatportOpen, setBeatportOpen] = useState(false);

  const selectFolder = useCallback((next: string) => {
    writeStorage(STORAGE_KEYS.folder, next);
    setFolder(next);
    setFolderModalOpen(false);
  }, []);

  const closeFolderModal = useCallback(() => setFolderModalOpen(false), []);

  const { toggle: togglePlayback, jumpBars } = playback;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === " ") {
        event.preventDefault();
        togglePlayback();
      } else if (event.key === "[") {
        jumpBars(-16);
      } else if (event.key === "]") {
        jumpBars(16);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlayback, jumpBars]);

  const { writeTags, undo, activeTrack, applyTrackPatch } = library;

  return (
    <div className="flex h-full flex-col bg-bg text-fg">
      <WaveformPlayer
        track={activeTrack}
        playback={playback}
        pendingCount={library.pendingCount}
        canUndo={library.canUndo}
        theme={theme}
        onThemeChange={setTheme}
        onOpenFolder={() => setFolderModalOpen(true)}
        onMatchBeatport={() => setBeatportOpen(true)}
        onWriteTags={writeTags}
        onUndo={undo}
      />

      <div className="relative flex min-h-0 flex-1">
        <TrackTable library={library} tracks={library.orderedTracks} />
        <TagSidebar
          groups={tagGroups.groups}
          targets={library.targetTracks}
          onApplyTag={library.applyTag}
          onAddTag={tagGroups.addTag}
          onAddGroup={tagGroups.addGroup}
        />
        {beatportOpen && activeTrack && (
          <BeatportDrawer
            key={activeTrack.id}
            track={activeTrack}
            overwrite={library.overwrite}
            onApply={(patch) => applyTrackPatch(activeTrack.id, patch)}
            onClose={() => setBeatportOpen(false)}
          />
        )}
      </div>

      {folderModalOpen && (
        <FolderModal currentFolder={folder} onSelect={selectFolder} onClose={closeFolderModal} />
      )}
    </div>
  );
}
