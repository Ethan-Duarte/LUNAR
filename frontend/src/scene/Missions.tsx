/** One entry in the local, source-linked field guide. Degrees are north/east positive. */
export interface Mission {
  id: string
  name: string
  agency: string
  country: string
  /** Historical event date in UTC. Regional study targets have no event date. */
  date_utc: string
  lat: number
  lon: number
  /** The legacy 'crashed' grouping includes deliberate impacts such as LCROSS. */
  status: 'landed' | 'crashed' | 'planned' | 'candidate' | 'retired'
  kind: 'crewed' | 'robotic'
  summary: string
  source_url: string
  story_url?: string
  question?: string
  location_note?: string
}
