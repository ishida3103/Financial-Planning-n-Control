import { repositories } from '@/data'
import { useSession } from '@/data/session'
import { DEFAULT_CATEGORIES } from '@/domain/default-categories'
import type { Profile } from '@/domain/schemas'

/** Creates a simulated profile, makes it active and seeds the starter categories. */
export async function createProfile(input: { name: string; monthlyIncomeMinor: number }): Promise<Profile> {
  const profile = await repositories.profiles.create({
    name: input.name,
    base_currency: 'BRL',
    monthly_income_minor: input.monthlyIncomeMinor,
  })
  useSession.getState().setActiveProfile(profile.id)
  for (const category of DEFAULT_CATEGORIES) {
    await repositories.categories.create({ ...category, parent_id: null })
  }
  return profile
}
