import { checkName } from '@race/core/race/names'

/** The racing name, kept on this device only (privacy page: "Saved on your device"). */
const NAME_KEY = 'race.name'

/** The saved name, if there is one and it still passes the checks (an old or hand-edited value doesn't). */
export function savedName(): string | null {
  try {
    const raw = localStorage.getItem(NAME_KEY)
    if (raw === null) return null
    const checked = checkName(raw)
    return checked.ok ? checked.name : null
  } catch {
    return null
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name)
  } catch {
    // Private mode or storage off: the name lasts for this room only.
  }
}
