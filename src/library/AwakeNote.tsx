// On Home after falling asleep: "You were last awake around...", when the app was closed before anyone
// answered it in the player.
import { useEffect, useState } from "react";
import { goBackTo, loadSitting, saveSitting, type Sitting } from "../player/sitting";
import { useCopy } from "../theme/copy";
import { CloseIcon } from "../ui/icons";
import { formatTime } from "../player/controls";

export default function AwakeNote({ onPlay, otherwise }: { onPlay: (fileId: number) => void; /** Shown when there's nothing to say. */ otherwise: React.ReactNode }) {
  const [sitting, setSitting] = useState<Sitting | null>(null);
  const copy = useCopy();
  useEffect(() => {
    loadSitting().then(setSitting);
  }, []);
  if (!sitting) return <>{otherwise}</>;
  const awake = () => {
    setSitting(null);
    saveSitting(null);
  };
  const back = () => {
    setSitting(null);
    goBackTo(sitting)
      .then(() => onPlay(sitting.fileId))
      .catch(() => {});
  };
  return (
    <div className="update-note" role="status">
      <button className="icon-btn update-note__close" onClick={awake} title="I was awake" data-sfx="back">
        <CloseIcon />
      </button>
      <p className="update-note__title" style={{ whiteSpace: "pre-line" }}>
        {copy.lastAwake(`${sitting.where} of ${sitting.titleName}, at ${formatTime(sitting.time)}`)}
      </p>
      <p className="update-note__text">Going back makes what played since unwatched again.</p>
      <div className="update-note__actions">
        <button className="btn btn--small btn--primary" onClick={back}>
          Go back there
        </button>
        <button className="btn btn--small" onClick={awake}>
          I was awake
        </button>
      </div>
    </div>
  );
}
