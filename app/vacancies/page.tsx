import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getSession } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

async function VacanciesContent() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'student') redirect('/')

  const supabase = createClient()
  const { data: vacancies, error } = await supabase
    .from('vacancies')
    .select(`
      id,
      division,
      vacancy_description,
      status,
      created_at,
      events:events (
        id,
        event_name,
        event_date,
        is_official,
        description
      ),
      skill_vacancy (
        skills (
          id,
          skill_name,
          status
        )
      )
    `)
    .eq('status', 'OPEN')
    .order('created_at', { ascending: false })

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-10">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-zinc-500">Hello, {session.full_name}</p>
          <h1 className="text-3xl font-semibold">Explore Vacancies</h1>
        </div>
        <Link
          href="/applications"
          className="rounded border px-4 py-2 text-sm font-medium"
        >
          My applications
        </Link>
      </div>

      {error && (
        <p className="rounded border border-red-200 bg-red-50 p-4 text-red-700">
          Could not load vacancies: {error.message}
        </p>
      )}

      {!error && vacancies?.length === 0 && (
        <p className="rounded border p-8 text-center text-zinc-500">
          No open vacancies right now.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {vacancies?.map((vacancy) => {
          const event = Array.isArray(vacancy.events)
            ? vacancy.events[0]
            : vacancy.events

          const skills = vacancy.skill_vacancy
            .map((entry: { skills: unknown }) => {
              const skill = entry.skills
              return Array.isArray(skill) ? skill[0] : skill
            })
            .filter((skill: { skill_name?: string } | null) =>
              Boolean(skill?.skill_name)
            )

          return (
            <Link
              key={vacancy.id}
              href={`/vacancies/${vacancy.id}`}
              className="rounded-xl border p-5 transition hover:border-zinc-400"
            >
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    {event?.event_name ?? 'Unknown event'}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">
                    {vacancy.division}
                  </h2>
                </div>
                {event?.is_official && (
                  <span className="rounded-full bg-blue-50 px-2 py-1 text-xs text-blue-700">
                    Official
                  </span>
                )}
              </div>

              {event?.event_date && (
                <p className="mb-3 text-sm text-zinc-600">
                  {new Date(`${event.event_date}T00:00:00`).toLocaleDateString()}
                </p>
              )}

              <p className="line-clamp-3 text-sm leading-6 text-zinc-700">
                {vacancy.vacancy_description}
              </p>

              {skills.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {skills.map((skill: { id: string; skill_name: string }) => (
                    <span
                      key={skill.id}
                      className="rounded-full bg-zinc-100 px-2 py-1 text-xs"
                    >
                      {skill.skill_name}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </main>
  )
}

export default function VacanciesPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-6 py-10 text-zinc-500">Loading vacancies...</main>}>
      <VacanciesContent />
    </Suspense>
  )
}
