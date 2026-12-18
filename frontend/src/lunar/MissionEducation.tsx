import { useState } from 'react'
import type { Mission } from '../scene/Missions'
import { guideDate, guideLocation, missionPhotos } from './missionNotes'
import { Help } from './Help'

interface Props {
  mission: Mission
  onStudy: () => void
  onSurface: () => void
  onScene?: () => void
  timeLabel: string
  terrainLabel?: string
}

const tabs = ['Mission', 'Hardware', 'Landscape', 'Try it', 'Sources'] as const

export function MissionEducation({ mission, onStudy, onSurface, onScene, timeLabel, terrainLabel }: Props) {
  const [tab, setTab] = useState<typeof tabs[number]>('Mission')
  const photo = missionPhotos[mission.id]
  const region = ['planned', 'candidate', 'retired'].includes(mission.status)
  const crewed = mission.kind === 'crewed'
  return <section className="mission-education" aria-label={'Mission guide: ' + mission.name}>
    <p className="v1-eyebrow">LUNAR / FIELD NOTES</p>
    <h2>{mission.name}</h2>
    <p>{mission.agency} · {crewed ? 'Crewed' : 'Robotic'} · {guideDate(mission)}</p>
    <nav className="v1-segment" aria-label="Mission guide tabs">
      {tabs.map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </nav>

    {tab === 'Mission' && <>
      <p>{mission.summary}</p>
      {mission.location_note && <p className="v1-note">{mission.location_note}</p>}
      {photo && <figure>
        <img src={import.meta.env.BASE_URL + 'lunar/history/' + mission.id + '.jpg'} alt={photo.caption} loading="lazy" />
        <figcaption>{photo.caption} <a href={photo.original} target="_blank" rel="noreferrer">NASA photograph ↗</a></figcaption>
      </figure>}
      <button onClick={onStudy}>Locate in the observatory ↗</button>
      {onScene && <button onClick={onScene}>Open expedition scene ↗</button>}
    </>}

    {tab === 'Hardware' && <>
      <h3>Understand the hardware</h3>
      <p>The expedition scene illustrates a {crewed
        ? 'crewed lander with a descent platform, ascent cabin and ladder'
        : 'robotic lander with an equipment bus, three legs and a camera'}.
        These are teaching models, not mission-specific engineering drawings.</p>
      {(mission.status !== 'landed' || mission.id.startsWith('lunokhod-')) &&
        <p>Here the virtual lander is a way to inspect the site. Its placement does not represent an actual landing.</p>}
      <ul>
        <li>Landing legs spread the weight of the vehicle across the ground.</li>
        <li>Look along the antenna direction for obstructions.</li>
        <li>Look for parts of the vehicle that shade one another even when the Sun clears the skyline.</li>
      </ul>
      {['apollo-15', 'apollo-16', 'apollo-17'].includes(mission.id) &&
        <p>The rover illustrates scale. Its position in this scene does not trace the crew’s route.</p>}
      {mission.id === 'apollo-11' && <p>The flag’s placement is illustrative.</p>}
      {onScene && <button onClick={onScene}>Inspect the hardware scene ↗</button>}
    </>}

    {tab === 'Landscape' && <>
      <h3>Read the landscape</h3>
      <p>{guideLocation(mission)}. {mission.location_note}</p>
      <p>{terrainLabel ?? 'Resolution varies by location.'} Adding detail to the display mesh cannot reveal
        rocks or slopes below the resolution of the elevation data.</p>
      <p>Watch the skyline from the marked observer. Moving the camera alone leaves the observer in place.</p>
      <button onClick={onSurface}>Inspect this surface ↗</button>
      <Help title="What the image cannot prove">
        <p>The scene uses terrain and the selected simulation time. It cannot establish touchdown safety or reconstruct the vehicle’s descent.</p>
      </Help>
    </>}

    {tab === 'Try it' && <>
      <h3>A short field exercise</h3>
      <p>{mission.question}</p>
      <ol>
        <li>Locate the marker and record the selected UTC, Sun and Earth status.</li>
        <li>Inspect the skyline from the marker. Check the terrain spacing.</li>
        <li>For comparisons, change one setting at a time. Try another location or adjust mast height in Advanced.</li>
      </ol>
      <button onClick={onStudy}>Begin at this location</button>
    </>}

    {tab === 'Sources' && <>
      <p>{guideLocation(mission)}. {mission.location_note}</p>
      <p><a href={mission.source_url} target="_blank" rel="noreferrer">
        {region ? 'USGS / IAU feature coordinates' : 'NASA spacecraft and impact table'} ↗
      </a></p>
      {mission.story_url && <p><a href={mission.story_url} target="_blank" rel="noreferrer">
        {mission.status === 'retired' ? 'Task order closure' : 'Mission background'} ↗
      </a></p>}
      {photo && <p><a href={photo.original} target="_blank" rel="noreferrer">NASA photograph ↗</a></p>}
      <p>{region
        ? 'The map uses a named feature for regional context. Plans can change.'
        : 'NASA lists event dates in UTC and positions in the DE421 mean Earth / polar axis frame. Reported digits do not guarantee positional accuracy.'}</p>
      <p>The guide is available offline. Reference links require a connection.</p>
    </>}

    <p className="v1-note">The scene uses illustrative hardware. Surface view shows terrain and the observer.</p>
    <p className="v1-note">Simulation time {timeLabel} UTC. Selecting a site keeps your chosen time.</p>
  </section>
}
