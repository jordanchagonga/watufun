import { Link } from 'react-router';
import { BRAND, Logo } from './components/common.tsx';

/**
 * Sounds that are licensed CC-BY need a credit. Keep this list in step with tools/sound/sounds.json
 * (every source with "credit_required": true). Our edits: trimmed, levelled, some layered with our own sounds.
 */
const CREDITS = [
  { use: 'Answer reveal (layered)', name: 'Deep Cinematic Impact', by: 'MeijstroAudio', url: 'https://freesound.org/people/MeijstroAudio/sounds/377303/', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  { use: 'Final seconds', name: 'Heartbeat, tense', by: 'WoodBetweenStudio', url: 'https://freesound.org/people/WoodBetweenStudio/sounds/879917/', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  { use: 'Correct answer', name: 'success.wav', by: 'grunz', url: 'https://freesound.org/people/grunz/sounds/109662/', license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/' },
  { use: 'Victory (layered)', name: 'Jingle_Win_00.wav', by: 'LittleRobotSoundFactory', url: 'https://freesound.org/people/LittleRobotSoundFactory/sounds/270466/', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
];

export default function CreditsPage() {
  return (
    <div className="host-page">
      <header className="host-head">
        <Link to="/">
          <Logo />
        </Link>
        <nav>
          <Link to="/">Join a game</Link>
        </nav>
      </header>
      <main className="scores credits">
        <h1>Sound credits</h1>
        <p className="muted">
          Most of {BRAND}'s sounds are made in-house or free to use. These come from Freesound and are used under Creative Commons
          licences. We trimmed and levelled them, and layered some with our own sounds.
        </p>
        <ul className="credits-list">
          {CREDITS.map((c) => (
            <li key={c.url}>
              <span className="muted">{c.use}</span>
              <span>
                <a href={c.url} target="_blank" rel="noopener noreferrer">
                  {c.name}
                </a>{' '}
                by {c.by}
              </span>
              <a className="muted" href={c.licenseUrl} target="_blank" rel="noopener noreferrer">
                {c.license}
              </a>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
