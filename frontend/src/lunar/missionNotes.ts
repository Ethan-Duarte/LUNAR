import type { Mission } from '../scene/Missions'

// The photographs are bundled locally. URLs are for optional source inspection.
export const missionPhotos: Record<string, { caption: string; original: string }> = {
  'apollo-11': {
    caption: 'Buzz Aldrin on the Moon during Apollo 11.',
    original: 'https://www.nasa.gov/wp-content/uploads/static/apollo50th/img/moonwalk.jpg',
  },
  'apollo-15': {
    caption: 'Apollo 15’s Lunar Roving Vehicle.',
    original: 'https://www.nasa.gov/wp-content/uploads/static/apollo50th/img/apollo15-missions.jpg',
  },
  'apollo-16': {
    caption: 'The lunar module and rover in the Descartes highlands during Apollo 16.',
    original: 'https://www.nasa.gov/wp-content/uploads/static/apollo50th/img/apollo16-missions.jpg',
  },
}

export function guideDate(mission: Mission) {
  if (mission.status === 'retired') return 'Retired target'
  if (mission.status === 'planned' || mission.status === 'candidate') return 'Target region'
  return mission.date_utc + ' UTC'
}

export function guideLocation({ lat, lon }: Mission) {
  return Math.abs(lat) + '° ' + (lat < 0 ? 'S' : 'N') + ', ' +
    Math.abs(lon) + '° ' + (lon < 0 ? 'W' : 'E')
}
