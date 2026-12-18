// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Mission } from '../scene/Missions'
import { MissionEducation } from './MissionEducation'
import { guideDate, guideLocation, missionPhotos } from './missionNotes'

const entries: Mission[] = JSON.parse(readFileSync('public/data/missions.json', 'utf-8'))
const props = { onStudy: () => {}, onSurface: () => {}, timeLabel: '2026-12-16 12:00' }
afterEach(cleanup)

it('renders each bundled story and each exercise with separate mission and coordinate citations', () => {
  expect(entries).toHaveLength(41)
  for (const mission of entries) {
    const view = render(<MissionEducation mission={mission} {...props} />)
    expect(view.container.textContent).toContain(mission.summary)
    expect(view.container.textContent).toContain(mission.location_note)
    fireEvent.click(screen.getByRole('button', { name: 'Try it' }))
    expect(view.container.textContent).toContain(mission.question)
    fireEvent.click(screen.getByRole('button', { name: 'Sources' }))
    const links = screen.getAllByRole('link').map(link => link.getAttribute('href'))
    expect(links).toContain(mission.source_url)
    expect(links).toContain(mission.story_url)
    expect(mission.story_url).not.toEqual(mission.source_url)
    expect(view.container.textContent).toContain(guideLocation(mission))
    view.unmount()
  }
})

it('keeps the reference epoch distinct from the time of a historical landing or impact', () => {
  const slim = entries.find(m => m.id === 'slim')!
  expect(guideDate(slim)).toBe('2024-01-19 UTC')
  expect(guideLocation(slim)).toBe('13.316° S, 25.251° E')
  const impact = entries.find(m => m.id === 'lcross-centaur')!
  render(<MissionEducation mission={impact} {...props} />)
  expect(screen.getByText(/Intentional impact/)).toBeTruthy()
  expect(screen.getByText(/2009-10-09 UTC/)).toBeTruthy()
  expect(screen.getByText(/2026-12-16 12:00 UTC/)).toBeTruthy()
})

it('labels a former mission target without fabricating a landing date', () => {
  const former = entries.find(m => m.id === 'apex-cp-12')!
  expect(former.status).toEqual('retired')
  expect(former.date_utc).toEqual('')
  render(<MissionEducation mission={former} {...props} />)
  expect(screen.getByText(/Retired target/)).toBeTruthy()
  expect(screen.getByText(/center of Schrödinger/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Sources' }))
  expect(screen.getByText(/Task order closure/).getAttribute('href')).toContain('ispace-inc.com')
  expect(screen.getByText(/USGS/).getAttribute('href')).toContain('/Feature/5381')
})

it('displays local photos and links to the precise NASA originals from the credits manifest', () => {
  const credits = JSON.parse(readFileSync('public/lunar/history/credits.json', 'utf-8'))
  expect(Object.keys(missionPhotos)).toHaveLength(credits.length)
  for (const { file, source } of credits) {
    const mission = entries.find(m => m.id + '.jpg' === file)!
    const view = render(<MissionEducation mission={mission} {...props} />)
    expect(screen.getByRole('img').getAttribute('src')).toBe(import.meta.env.BASE_URL + 'lunar/history/' + file)
    expect(screen.getByRole('link').getAttribute('href')).toBe(source)
    view.unmount()
  }
})
